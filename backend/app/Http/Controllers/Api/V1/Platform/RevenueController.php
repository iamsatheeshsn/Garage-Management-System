<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Enums\TenantStatus;
use App\Domain\Tenancy\Models\Plan;
use App\Domain\Tenancy\Models\Tenant;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RevenueController extends Controller
{
    /** Fallback monthly list prices (INR) when plan meta is empty */
    private const DEFAULT_MONTHLY = [
        'starter' => 1999.0,
        'growth' => 4999.0,
        'enterprise' => 14999.0,
    ];

    public function __invoke(Request $request): JsonResponse
    {
        $tenant = $this->resolveTenantFilter($request);

        $tenantQuery = Tenant::query()->with('plan');
        if ($tenant) {
            $tenantQuery->where('id', $tenant->id);
        }

        $tenants = (clone $tenantQuery)->orderBy('legal_name')->get();

        $currency = $tenant?->currency_code
            ?: ($tenants->first()?->currency_code ?: 'INR');
        $currency = strtoupper((string) $currency);

        $paying = 0.0;
        $pipeline = 0.0;
        $atRisk = 0.0;
        $churned = 0.0;
        $payingGarages = 0;
        $trialGarages = 0;
        $suspendedGarages = 0;
        $pastDueGarages = 0;

        $byPlan = [];
        $contributors = [];

        foreach ($tenants as $t) {
            $status = $t->status instanceof TenantStatus ? $t->status->value : (string) $t->status;
            $price = $this->monthlyPrice($t->plan);
            $planCode = $t->plan?->code ?: 'unassigned';
            $planName = $t->plan?->name ?: 'Unassigned';

            if (! isset($byPlan[$planCode])) {
                $byPlan[$planCode] = [
                    'code' => $planCode,
                    'name' => $planName,
                    'monthly_price' => $price,
                    'garages' => 0,
                    'paying_garages' => 0,
                    'mrr' => 0.0,
                    'pipeline_mrr' => 0.0,
                ];
            }
            $byPlan[$planCode]['garages']++;

            $row = [
                'uuid' => $t->uuid,
                'slug' => $t->slug,
                'legal_name' => $t->legal_name,
                'status' => $status,
                'plan' => $planName,
                'plan_code' => $planCode,
                'monthly_price' => $price,
                'mrr_contribution' => 0.0,
                'currency' => strtoupper((string) ($t->currency_code ?: $currency)),
            ];

            if (in_array($status, ['active', 'past_due'], true)) {
                $paying += $price;
                $payingGarages++;
                $byPlan[$planCode]['paying_garages']++;
                $byPlan[$planCode]['mrr'] += $price;
                $row['mrr_contribution'] = $price;
                if ($status === 'past_due') {
                    $pastDueGarages++;
                    $atRisk += $price;
                }
            } elseif ($status === 'trial') {
                $pipeline += $price;
                $trialGarages++;
                $byPlan[$planCode]['pipeline_mrr'] += $price;
            } elseif (in_array($status, ['suspended', 'cancelled', 'archived'], true)) {
                $churned += $price;
                if ($status === 'suspended') {
                    $suspendedGarages++;
                }
            }

            $contributors[] = $row;
        }

        usort($contributors, fn ($a, $b) => $b['mrr_contribution'] <=> $a['mrr_contribution']);

        $planMix = array_values($byPlan);
        usort($planMix, fn ($a, $b) => $b['mrr'] <=> $a['mrr']);

        $mrr = round($paying, 2);
        $arr = round($mrr * 12, 2);
        $arpu = $payingGarages > 0 ? round($mrr / $payingGarages, 2) : 0.0;

        $catalog = Plan::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->get()
            ->map(fn (Plan $p) => [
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
            'currency' => $currency,
            'pricing_basis' => 'plan_list_price',
            'summary' => [
                'mrr' => $mrr,
                'arr' => $arr,
                'arpu' => $arpu,
                'pipeline_mrr' => round($pipeline, 2),
                'at_risk_mrr' => round($atRisk, 2),
                'churned_capacity_mrr' => round($churned, 2),
                'paying_garages' => $payingGarages,
                'trial_garages' => $trialGarages,
                'suspended_garages' => $suspendedGarages,
                'past_due_garages' => $pastDueGarages,
                'garages_total' => $tenants->count(),
            ],
            'by_plan' => array_map(function (array $p) {
                $p['mrr'] = round($p['mrr'], 2);
                $p['pipeline_mrr'] = round($p['pipeline_mrr'], 2);
                $p['monthly_price'] = round($p['monthly_price'], 2);

                return $p;
            }, $planMix),
            'trend' => $this->mrrTrend($tenants),
            'top_garages' => array_slice($contributors, 0, 10),
            'catalog' => $catalog,
            'generated_at' => now()->toIso8601String(),
        ]);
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

    /**
     * Estimated MRR added by month (paying garages created that month × list price).
     *
     * @param  \Illuminate\Support\Collection<int, Tenant>  $tenants
     * @return list<array{period: string, label: string, new_mrr: float, new_paying: int}>
     */
    protected function mrrTrend($tenants): array
    {
        $start = now()->startOfMonth()->subMonths(11);
        $buckets = [];
        for ($i = 0; $i < 12; $i++) {
            $month = $start->copy()->addMonths($i);
            $key = $month->format('Y-m');
            $buckets[$key] = [
                'period' => $key,
                'label' => $month->format('M Y'),
                'new_mrr' => 0.0,
                'new_paying' => 0,
            ];
        }

        foreach ($tenants as $t) {
            $status = $t->status instanceof TenantStatus ? $t->status->value : (string) $t->status;
            if (! in_array($status, ['active', 'past_due'], true)) {
                continue;
            }
            $created = $t->created_at;
            if (! $created) {
                continue;
            }
            $key = $created->format('Y-m');
            if (! isset($buckets[$key])) {
                continue;
            }
            $price = $this->monthlyPrice($t->plan);
            $buckets[$key]['new_mrr'] += $price;
            $buckets[$key]['new_paying']++;
        }

        return array_values(array_map(function (array $b) {
            $b['new_mrr'] = round($b['new_mrr'], 2);

            return $b;
        }, $buckets));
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
