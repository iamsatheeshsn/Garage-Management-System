<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Billing\Models\SubscriptionTaxRate;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Models\Plan;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class SubscriptionTaxRateController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $status = $request->query('status');
        $type = $request->query('tax_type');
        $search = $request->query('q');

        $query = SubscriptionTaxRate::query()->orderByDesc('is_default')->orderBy('name');

        if (is_string($type) && $type !== '') {
            $query->where('tax_type', $type);
        }

        if ($status === 'active') {
            $query->where('is_active', true);
        } elseif ($status === 'inactive') {
            $query->where('is_active', false);
        }

        if (is_string($search) && trim($search) !== '') {
            $term = '%'.trim($search).'%';
            $query->where(function ($q) use ($term) {
                $q->where('code', 'like', $term)
                    ->orWhere('name', 'like', $term)
                    ->orWhere('description', 'like', $term)
                    ->orWhere('region', 'like', $term)
                    ->orWhere('country_code', 'like', $term);
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $all = SubscriptionTaxRate::query();
        $summary = [
            'total' => (clone $all)->count(),
            'active' => (clone $all)->where('is_active', true)->count(),
            'inactive' => (clone $all)->where('is_active', false)->count(),
            'defaults' => (clone $all)->where('is_default', true)->where('is_active', true)->count(),
            'avg_rate' => round((float) ((clone $all)->where('is_active', true)->avg('rate_percent') ?: 0), 2),
        ];

        $plans = Plan::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['uuid', 'code', 'name'])
            ->map(fn (Plan $p) => [
                'uuid' => $p->uuid,
                'code' => $p->code,
                'name' => $p->name,
            ])
            ->values()
            ->all();

        return ApiResponse::success(
            [
                'summary' => $summary,
                'tax_types' => SubscriptionTaxRate::TYPES,
                'plans' => $plans,
                'taxes' => $items->getCollection()->map(fn (SubscriptionTaxRate $t) => $this->transform($t))->values(),
                'generated_at' => now()->toIso8601String(),
            ],
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
            ]
        );
    }

    public function show(string $uuid): JsonResponse
    {
        $tax = SubscriptionTaxRate::query()->where('uuid', $uuid)->firstOrFail();

        return ApiResponse::success($this->transform($tax));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);

        $tax = DB::transaction(function () use ($data) {
            $payload = $this->payloadFromValidated($data);
            if ($payload['is_default']) {
                SubscriptionTaxRate::query()->where('is_default', true)->update(['is_default' => false]);
            }

            return SubscriptionTaxRate::query()->create([
                'uuid' => (string) Str::uuid(),
                ...$payload,
            ]);
        });

        return ApiResponse::success($this->transform($tax), status: 201);
    }

    public function update(Request $request, string $uuid): JsonResponse
    {
        $tax = SubscriptionTaxRate::query()->where('uuid', $uuid)->firstOrFail();
        $data = $this->validated($request, $tax);

        DB::transaction(function () use ($tax, $data) {
            $payload = $this->payloadFromValidated($data);
            if ($payload['is_default']) {
                SubscriptionTaxRate::query()
                    ->where('is_default', true)
                    ->where('id', '!=', $tax->id)
                    ->update(['is_default' => false]);
            }
            $tax->fill($payload)->save();
        });

        return ApiResponse::success($this->transform($tax->fresh()));
    }

    public function destroy(string $uuid): JsonResponse
    {
        $tax = SubscriptionTaxRate::query()->where('uuid', $uuid)->firstOrFail();
        $tax->delete();

        return ApiResponse::success(['uuid' => $uuid, 'deleted' => true]);
    }

    public function toggle(string $uuid): JsonResponse
    {
        $tax = SubscriptionTaxRate::query()->where('uuid', $uuid)->firstOrFail();
        $tax->is_active = ! $tax->is_active;
        if (! $tax->is_active) {
            $tax->is_default = false;
        }
        $tax->save();

        return ApiResponse::success($this->transform($tax->fresh()));
    }

    public function setDefault(string $uuid): JsonResponse
    {
        $tax = SubscriptionTaxRate::query()->where('uuid', $uuid)->firstOrFail();

        if (! $tax->is_active) {
            throw ValidationException::withMessages([
                'status' => ['Activate the tax rate before setting it as default.'],
            ]);
        }

        DB::transaction(function () use ($tax) {
            SubscriptionTaxRate::query()->where('is_default', true)->update(['is_default' => false]);
            $tax->is_default = true;
            $tax->save();
        });

        return ApiResponse::success($this->transform($tax->fresh()));
    }

    public function calculate(Request $request): JsonResponse
    {
        $data = $request->validate([
            'uuid' => ['nullable', 'uuid', 'exists:subscription_tax_rates,uuid'],
            'code' => ['nullable', 'string', 'max:40'],
            'amount' => ['required', 'numeric', 'min:0'],
            'plan_code' => ['nullable', 'string', 'max:50'],
        ]);

        if (empty($data['uuid']) && empty($data['code'])) {
            throw ValidationException::withMessages([
                'code' => ['Provide a tax rate code or uuid.'],
            ]);
        }

        $tax = ! empty($data['uuid'])
            ? SubscriptionTaxRate::query()->where('uuid', $data['uuid'])->firstOrFail()
            : SubscriptionTaxRate::query()
                ->whereRaw('UPPER(code) = ?', [strtoupper(trim((string) $data['code']))])
                ->first();

        if (! $tax) {
            throw ValidationException::withMessages(['code' => ['Tax rate not found.']]);
        }

        $amount = round((float) $data['amount'], 2);
        $planCode = isset($data['plan_code']) ? strtolower(trim($data['plan_code'])) : null;
        $planCodes = collect($tax->plan_codes ?? [])->map(fn ($c) => strtolower((string) $c))->filter()->values();

        $eligible = $tax->is_active;
        $reason = null;

        if (! $tax->is_active) {
            $reason = 'Tax rate is inactive.';
        } elseif ($planCodes->isNotEmpty() && $planCode && ! $planCodes->contains($planCode)) {
            $eligible = false;
            $reason = 'Tax rate does not apply to this plan.';
        }

        $calc = $eligible ? $tax->calculate($amount) : ['tax' => 0.0, 'net' => $amount, 'gross' => $amount];

        return ApiResponse::success([
            'eligible' => $eligible,
            'reason' => $reason,
            'input_amount' => $amount,
            'tax' => $calc['tax'],
            'net' => $calc['net'],
            'gross' => $calc['gross'],
            'tax_rate' => $this->transform($tax),
        ]);
    }

    protected function validated(Request $request, ?SubscriptionTaxRate $existing = null): array
    {
        $codeRule = Rule::unique('subscription_tax_rates', 'code')->whereNull('deleted_at');
        if ($existing) {
            $codeRule = $codeRule->ignore($existing->id);
        }

        $data = $request->validate([
            'code' => ['required', 'string', 'max:40', 'regex:/^[A-Za-z0-9_-]+$/', $codeRule],
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'tax_type' => ['required', Rule::in(SubscriptionTaxRate::TYPES)],
            'rate_percent' => ['required', 'numeric', 'min:0', 'max:100'],
            'is_inclusive' => ['sometimes', 'boolean'],
            'currency_code' => ['nullable', 'string', 'size:3'],
            'country_code' => ['nullable', 'string', 'size:2'],
            'region' => ['nullable', 'string', 'max:100'],
            'plan_codes' => ['nullable', 'array'],
            'plan_codes.*' => ['string', 'max:50', 'exists:plans,code'],
            'is_default' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        return $data;
    }

    protected function payloadFromValidated(array $data): array
    {
        $planCodes = collect($data['plan_codes'] ?? [])
            ->map(fn ($c) => strtolower(trim((string) $c)))
            ->filter()
            ->unique()
            ->values()
            ->all();

        $isActive = array_key_exists('is_active', $data) ? (bool) $data['is_active'] : true;
        $isDefault = array_key_exists('is_default', $data) ? (bool) $data['is_default'] : false;
        if (! $isActive) {
            $isDefault = false;
        }

        return [
            'code' => strtoupper(trim($data['code'])),
            'name' => trim($data['name']),
            'description' => $data['description'] ?? null,
            'tax_type' => $data['tax_type'],
            'rate_percent' => round((float) $data['rate_percent'], 4),
            'is_inclusive' => (bool) ($data['is_inclusive'] ?? false),
            'currency_code' => strtoupper((string) ($data['currency_code'] ?? 'INR')),
            'country_code' => isset($data['country_code']) && $data['country_code'] !== ''
                ? strtoupper($data['country_code'])
                : null,
            'region' => $data['region'] ?? null,
            'plan_codes' => $planCodes === [] ? null : $planCodes,
            'is_default' => $isDefault,
            'is_active' => $isActive,
            'notes' => $data['notes'] ?? null,
        ];
    }

    protected function transform(SubscriptionTaxRate $tax): array
    {
        return [
            'uuid' => $tax->uuid,
            'code' => $tax->code,
            'name' => $tax->name,
            'description' => $tax->description,
            'tax_type' => $tax->tax_type,
            'rate_percent' => (float) $tax->rate_percent,
            'is_inclusive' => (bool) $tax->is_inclusive,
            'currency' => strtoupper((string) ($tax->currency_code ?: 'INR')),
            'country_code' => $tax->country_code,
            'region' => $tax->region,
            'plan_codes' => $tax->plan_codes ?? [],
            'applies_to_all_plans' => empty($tax->plan_codes),
            'is_default' => (bool) $tax->is_default,
            'is_active' => (bool) $tax->is_active,
            'status' => $tax->effectiveStatus(),
            'notes' => $tax->notes,
            'created_at' => optional($tax->created_at)?->toIso8601String(),
            'updated_at' => optional($tax->updated_at)?->toIso8601String(),
        ];
    }
}
