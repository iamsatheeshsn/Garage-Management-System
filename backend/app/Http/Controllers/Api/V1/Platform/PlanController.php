<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Models\Plan;
use App\Domain\Tenancy\Models\PlanEntitlement;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class PlanController extends Controller
{
    /** Default entitlement catalog for SaaS plans */
    public const FEATURE_KEYS = [
        'inventory.transfers',
        'billing.cashier_sessions',
        'notifications.sms',
        'reports.advanced',
        'multi_currency',
    ];

    public function index(Request $request): JsonResponse
    {
        $includeInactive = $request->boolean('include_inactive');

        $query = Plan::query()->with(['entitlements', 'tenants'])->orderBy('name');
        if (! $includeInactive) {
            $query->where('is_active', true);
        }

        $plans = $query->get()->map(fn (Plan $plan) => $this->transform($plan));

        $summary = [
            'plans_total' => Plan::query()->count(),
            'plans_active' => Plan::query()->where('is_active', true)->count(),
            'plans_inactive' => Plan::query()->where('is_active', false)->count(),
            'garages_on_plans' => (int) Plan::query()->withCount('tenants')->get()->sum('tenants_count'),
        ];

        return ApiResponse::success([
            'summary' => $summary,
            'feature_catalog' => collect(self::FEATURE_KEYS)->map(fn ($key) => [
                'feature_key' => $key,
                'label' => str_replace(['_', '.'], [' ', ' · '], $key),
            ])->values()->all(),
            'plans' => $plans,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'code' => ['required', 'alpha_dash', 'max:50', 'unique:plans,code'],
            'name' => ['required', 'string', 'max:100'],
            'max_branches' => ['required', 'integer', 'min:1', 'max:10000'],
            'max_users' => ['required', 'integer', 'min:1', 'max:100000'],
            'max_storage_mb' => ['required', 'integer', 'min:1', 'max:1048576'],
            'monthly_price' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'size:3'],
            'is_active' => ['nullable', 'boolean'],
            'entitlements' => ['nullable', 'array'],
            'entitlements.*.feature_key' => ['required_with:entitlements', 'string', 'max:100'],
            'entitlements.*.is_enabled' => ['required_with:entitlements', 'boolean'],
        ]);

        $plan = DB::transaction(function () use ($data) {
            $plan = Plan::query()->create([
                'uuid' => (string) Str::uuid(),
                'code' => strtolower($data['code']),
                'name' => $data['name'],
                'max_branches' => $data['max_branches'],
                'max_users' => $data['max_users'],
                'max_storage_mb' => $data['max_storage_mb'],
                'is_active' => $data['is_active'] ?? true,
                'meta_json' => [
                    'monthly_price' => isset($data['monthly_price']) ? (float) $data['monthly_price'] : 0,
                    'currency' => strtoupper($data['currency'] ?? 'INR'),
                ],
            ]);

            $this->syncEntitlements($plan, $data['entitlements'] ?? []);

            return $plan->load(['entitlements', 'tenants']);
        });

        return ApiResponse::success($this->transform($plan), status: 201);
    }

    public function update(Request $request, string $uuid): JsonResponse
    {
        $plan = Plan::query()->where('uuid', $uuid)->firstOrFail();

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:100'],
            'max_branches' => ['sometimes', 'integer', 'min:1', 'max:10000'],
            'max_users' => ['sometimes', 'integer', 'min:1', 'max:100000'],
            'max_storage_mb' => ['sometimes', 'integer', 'min:1', 'max:1048576'],
            'monthly_price' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'size:3'],
            'is_active' => ['sometimes', 'boolean'],
            'entitlements' => ['nullable', 'array'],
            'entitlements.*.feature_key' => ['required_with:entitlements', 'string', 'max:100'],
            'entitlements.*.is_enabled' => ['required_with:entitlements', 'boolean'],
            'code' => [
                'sometimes',
                'alpha_dash',
                'max:50',
                Rule::unique('plans', 'code')->ignore($plan->id),
            ],
        ]);

        DB::transaction(function () use ($plan, $data) {
            $meta = is_array($plan->meta_json) ? $plan->meta_json : [];
            if (array_key_exists('monthly_price', $data)) {
                $meta['monthly_price'] = (float) ($data['monthly_price'] ?? 0);
            }
            if (array_key_exists('currency', $data) && $data['currency']) {
                $meta['currency'] = strtoupper($data['currency']);
            }

            $fill = collect($data)->only([
                'name', 'max_branches', 'max_users', 'max_storage_mb', 'is_active', 'code',
            ])->filter(fn ($v) => $v !== null)->all();

            if (isset($fill['code'])) {
                $fill['code'] = strtolower($fill['code']);
            }

            $plan->fill($fill);
            $plan->meta_json = $meta;
            $plan->save();

            if (array_key_exists('entitlements', $data)) {
                $this->syncEntitlements($plan, $data['entitlements'] ?? []);
            }
        });

        return ApiResponse::success($this->transform($plan->fresh()->load(['entitlements', 'tenants'])));
    }

    public function destroy(string $uuid): JsonResponse
    {
        $plan = Plan::query()->withCount('tenants')->where('uuid', $uuid)->firstOrFail();

        if ($plan->tenants_count > 0) {
            return ApiResponse::error(
                'Cannot delete a plan that still has garages assigned. Deactivate it or reassign garages first.',
                'PLAN_IN_USE',
                422
            );
        }

        $plan->entitlements()->delete();
        $plan->delete();

        return ApiResponse::success([
            'uuid' => $uuid,
            'deleted' => true,
        ]);
    }

    /**
     * @param  list<array{feature_key: string, is_enabled: bool}>  $entitlements
     */
    protected function syncEntitlements(Plan $plan, array $entitlements): void
    {
        $map = collect($entitlements)->keyBy('feature_key');

        foreach (self::FEATURE_KEYS as $key) {
            $enabled = (bool) ($map[$key]['is_enabled'] ?? false);
            PlanEntitlement::query()->updateOrCreate(
                ['plan_id' => $plan->id, 'feature_key' => $key],
                ['is_enabled' => $enabled]
            );
        }
    }

    protected function transform(Plan $plan): array
    {
        $meta = is_array($plan->meta_json) ? $plan->meta_json : [];

        return [
            'uuid' => $plan->uuid,
            'code' => $plan->code,
            'name' => $plan->name,
            'max_branches' => $plan->max_branches,
            'max_users' => $plan->max_users,
            'max_storage_mb' => $plan->max_storage_mb,
            'is_active' => (bool) $plan->is_active,
            'monthly_price' => is_numeric($meta['monthly_price'] ?? null) ? (float) $meta['monthly_price'] : null,
            'currency' => strtoupper((string) (($meta['currency'] ?? null) ?: 'INR')),
            'garages_count' => $plan->relationLoaded('tenants')
                ? $plan->tenants->count()
                : $plan->tenants()->count(),
            'entitlements' => $plan->entitlements->map(fn ($e) => [
                'feature_key' => $e->feature_key,
                'is_enabled' => (bool) $e->is_enabled,
                'limit_value' => $e->limit_value,
            ])->values(),
        ];
    }
}
