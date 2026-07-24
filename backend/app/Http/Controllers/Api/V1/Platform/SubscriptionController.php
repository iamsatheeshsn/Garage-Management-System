<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Enums\TenantStatus;
use App\Domain\Tenancy\Models\Plan;
use App\Domain\Tenancy\Models\Tenant;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class SubscriptionController extends Controller
{
    private const DEFAULT_MONTHLY = [
        'starter' => 1999.0,
        'growth' => 4999.0,
        'enterprise' => 14999.0,
    ];

    public function index(Request $request): JsonResponse
    {
        $tenant = $this->resolveTenantFilter($request);
        $status = $request->query('status');
        $planCode = $request->query('plan_code');

        $query = Tenant::query()->with('plan')->orderBy('legal_name');
        if ($tenant) {
            $query->where('id', $tenant->id);
        }
        if (is_string($status) && $status !== '') {
            $query->where('status', $status);
        }
        if (is_string($planCode) && $planCode !== '') {
            $query->whereHas('plan', fn ($q) => $q->where('code', $planCode));
        }

        $tenants = $query->get();
        $rows = $tenants->map(fn (Tenant $t) => $this->transform($t))->values()->all();

        $all = Tenant::query()->with('plan');
        if ($tenant) {
            $all->where('id', $tenant->id);
        }
        $allTenants = $all->get();

        $mrr = 0.0;
        $pipeline = 0.0;
        $counts = [
            'active' => 0,
            'trial' => 0,
            'past_due' => 0,
            'suspended' => 0,
            'cancelled' => 0,
            'archived' => 0,
        ];

        foreach ($allTenants as $t) {
            $st = $t->status instanceof TenantStatus ? $t->status->value : (string) $t->status;
            if (isset($counts[$st])) {
                $counts[$st]++;
            }
            $price = $this->monthlyPrice($t->plan);
            if (in_array($st, ['active', 'past_due'], true)) {
                $mrr += $price;
            } elseif ($st === 'trial') {
                $pipeline += $price;
            }
        }

        $plans = Plan::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['uuid', 'code', 'name', 'meta_json'])
            ->map(fn (Plan $p) => [
                'uuid' => $p->uuid,
                'code' => $p->code,
                'name' => $p->name,
                'monthly_price' => $this->monthlyPrice($p),
                'currency' => strtoupper((string) (($p->meta_json['currency'] ?? null) ?: 'INR')),
            ])
            ->values()
            ->all();

        return ApiResponse::success([
            'scope' => $tenant ? [
                'mode' => 'tenant',
                'uuid' => $tenant->uuid,
                'slug' => $tenant->slug,
                'legal_name' => $tenant->legal_name,
            ] : [
                'mode' => 'platform',
                'uuid' => null,
                'slug' => null,
                'legal_name' => null,
            ],
            'summary' => [
                'subscriptions_total' => $allTenants->count(),
                'paying' => $counts['active'] + $counts['past_due'],
                'trial' => $counts['trial'],
                'suspended' => $counts['suspended'],
                'past_due' => $counts['past_due'],
                'mrr' => round($mrr, 2),
                'pipeline_mrr' => round($pipeline, 2),
                'by_status' => $counts,
            ],
            'plans' => $plans,
            'subscriptions' => $rows,
            'generated_at' => now()->toIso8601String(),
        ]);
    }

    public function update(Request $request, string $uuid): JsonResponse
    {
        $tenant = Tenant::query()->with('plan')->where('uuid', $uuid)->firstOrFail();

        $data = $request->validate([
            'plan_code' => ['sometimes', 'string', 'exists:plans,code'],
            'status' => ['sometimes', Rule::in(['trial', 'active', 'past_due', 'suspended', 'cancelled', 'archived'])],
            'clear_trial' => ['sometimes', 'boolean'],
        ]);

        if (isset($data['plan_code'])) {
            $plan = Plan::query()->where('code', $data['plan_code'])->firstOrFail();
            $tenant->plan_id = $plan->id;
        }

        if (isset($data['status'])) {
            $tenant->status = TenantStatus::from($data['status']);
            $tenant->suspended_at = $tenant->status === TenantStatus::Suspended ? now() : null;
            if ($tenant->status === TenantStatus::Active && $request->boolean('clear_trial')) {
                $tenant->trial_ends_at = null;
            }
        }

        $tenant->save();

        return ApiResponse::success($this->transform($tenant->fresh()->load('plan')));
    }

    public function extendTrial(Request $request, string $uuid): JsonResponse
    {
        $data = $request->validate([
            'days' => ['nullable', 'integer', 'min:1', 'max:365'],
        ]);

        $days = (int) ($data['days'] ?? 14);
        $tenant = Tenant::query()->with('plan')->where('uuid', $uuid)->firstOrFail();

        $base = $tenant->trial_ends_at && $tenant->trial_ends_at->isFuture()
            ? $tenant->trial_ends_at
            : now();

        $tenant->status = TenantStatus::Trial;
        $tenant->trial_ends_at = $base->copy()->addDays($days);
        $tenant->suspended_at = null;
        $tenant->save();

        return ApiResponse::success($this->transform($tenant->fresh()->load('plan')));
    }

    protected function transform(Tenant $tenant): array
    {
        $status = $tenant->status instanceof TenantStatus ? $tenant->status->value : (string) $tenant->status;
        $price = $this->monthlyPrice($tenant->plan);
        $currency = strtoupper((string) ($tenant->currency_code ?: (($tenant->plan?->meta_json['currency'] ?? null) ?: 'INR')));
        $isPaying = in_array($status, ['active', 'past_due'], true);

        return [
            'uuid' => $tenant->uuid,
            'slug' => $tenant->slug,
            'legal_name' => $tenant->legal_name,
            'trade_name' => $tenant->trade_name,
            'status' => $status,
            'currency' => $currency,
            'plan' => $tenant->plan ? [
                'code' => $tenant->plan->code,
                'name' => $tenant->plan->name,
                'monthly_price' => $price,
            ] : null,
            'monthly_price' => $price,
            'mrr_contribution' => $isPaying ? $price : 0.0,
            'trial_ends_at' => optional($tenant->trial_ends_at)?->toIso8601String(),
            'suspended_at' => optional($tenant->suspended_at)?->toIso8601String(),
            'started_at' => optional($tenant->created_at)?->toIso8601String(),
            'is_paying' => $isPaying,
        ];
    }

    protected function monthlyPrice(?Plan $plan): float
    {
        if (! $plan) {
            return 0.0;
        }
        $meta = is_array($plan->meta_json) ? $plan->meta_json : [];
        if (isset($meta['monthly_price']) && is_numeric($meta['monthly_price'])) {
            return round((float) $meta['monthly_price'], 2);
        }

        return self::DEFAULT_MONTHLY[$plan->code] ?? 0.0;
    }

    protected function resolveTenantFilter(Request $request): ?Tenant
    {
        $uuid = $request->query('tenant_uuid');
        if (! is_string($uuid) || $uuid === '') {
            return null;
        }

        return Tenant::query()->where('uuid', $uuid)->first();
    }
}
