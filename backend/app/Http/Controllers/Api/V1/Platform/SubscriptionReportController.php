<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Enums\TenantStatus;
use App\Domain\Tenancy\Models\Plan;
use App\Domain\Tenancy\Models\Tenant;
use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SubscriptionReportController extends Controller
{
    private const DEFAULT_MONTHLY = [
        'starter' => 1999.0,
        'growth' => 4999.0,
        'enterprise' => 14999.0,
    ];

    public function __invoke(Request $request): JsonResponse
    {
        $from = $this->parseDate($request->query('from'), now()->startOfMonth()->subMonths(11)->toDateString());
        $to = $this->parseDate($request->query('to'), now()->toDateString());
        if ($from->gt($to)) {
            [$from, $to] = [$to->copy()->startOfDay(), $from->copy()->endOfDay()];
        } else {
            $from = $from->startOfDay();
            $to = $to->endOfDay();
        }

        $statusFilter = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $planCode = is_string($request->query('plan_code')) ? trim($request->query('plan_code')) : '';
        $tenant = $this->resolveTenantFilter($request);

        $base = Tenant::query()->with('plan');
        if ($tenant) {
            $base->where('id', $tenant->id);
        }

        // Snapshot: all current subscriptions (optional status/plan filter)
        $snapshotQuery = (clone $base);
        if ($statusFilter !== '') {
            $snapshotQuery->where('status', $statusFilter);
        }
        if ($planCode !== '') {
            $snapshotQuery->whereHas('plan', fn ($q) => $q->where('code', $planCode));
        }
        $snapshot = $snapshotQuery->orderBy('legal_name')->get();

        // Cohort: subscriptions started in period (for trend / new starts)
        $startsQuery = (clone $base)->whereBetween('created_at', [$from, $to]);
        if ($planCode !== '') {
            $startsQuery->whereHas('plan', fn ($q) => $q->where('code', $planCode));
        }
        if ($statusFilter !== '') {
            $startsQuery->where('status', $statusFilter);
        }
        $starts = $startsQuery->get();

        $currency = $tenant?->currency_code
            ?: ($snapshot->first()?->currency_code ?: 'INR');
        $currency = strtoupper((string) $currency);

        $byStatus = [
            'active' => 0,
            'trial' => 0,
            'past_due' => 0,
            'suspended' => 0,
            'cancelled' => 0,
            'archived' => 0,
        ];
        $mrr = 0.0;
        $pipeline = 0.0;
        $atRisk = 0.0;
        $churnedCapacity = 0.0;
        $paying = 0;
        $byPlan = [];

        $lines = [];
        $trialsEnding = [];

        foreach ($snapshot as $t) {
            $st = $t->status instanceof TenantStatus ? $t->status->value : (string) $t->status;
            if (isset($byStatus[$st])) {
                $byStatus[$st]++;
            }
            $price = $this->monthlyPrice($t->plan);
            $planCodeRow = $t->plan?->code ?: 'unassigned';
            $planName = $t->plan?->name ?: 'Unassigned';
            $isPaying = in_array($st, ['active', 'past_due'], true);

            if (! isset($byPlan[$planCodeRow])) {
                $byPlan[$planCodeRow] = [
                    'code' => $planCodeRow,
                    'name' => $planName,
                    'monthly_price' => $price,
                    'garages' => 0,
                    'paying' => 0,
                    'trial' => 0,
                    'mrr' => 0.0,
                    'pipeline_mrr' => 0.0,
                ];
            }
            $byPlan[$planCodeRow]['garages']++;

            if ($isPaying) {
                $mrr += $price;
                $paying++;
                $byPlan[$planCodeRow]['paying']++;
                $byPlan[$planCodeRow]['mrr'] += $price;
                if ($st === 'past_due') {
                    $atRisk += $price;
                }
            } elseif ($st === 'trial') {
                $pipeline += $price;
                $byPlan[$planCodeRow]['trial']++;
                $byPlan[$planCodeRow]['pipeline_mrr'] += $price;
            } elseif (in_array($st, ['suspended', 'cancelled', 'archived'], true)) {
                $churnedCapacity += $price;
            }

            $row = [
                'uuid' => $t->uuid,
                'slug' => $t->slug,
                'legal_name' => $t->legal_name,
                'trade_name' => $t->trade_name,
                'status' => $st,
                'plan' => $planName,
                'plan_code' => $planCodeRow === 'unassigned' ? null : $planCodeRow,
                'monthly_price' => $price,
                'mrr_contribution' => $isPaying ? $price : 0.0,
                'currency' => strtoupper((string) ($t->currency_code ?: $currency)),
                'trial_ends_at' => optional($t->trial_ends_at)?->toIso8601String(),
                'suspended_at' => optional($t->suspended_at)?->toIso8601String(),
                'started_at' => optional($t->created_at)?->toIso8601String(),
                'is_paying' => $isPaying,
                'days_on_trial' => null,
                'trial_days_left' => null,
            ];

            if ($st === 'trial' && $t->trial_ends_at) {
                $row['trial_days_left'] = (int) now()->startOfDay()->diffInDays($t->trial_ends_at->copy()->startOfDay(), false);
                if ($t->created_at) {
                    $row['days_on_trial'] = (int) $t->created_at->startOfDay()->diffInDays(now()->startOfDay());
                }
                if ($t->trial_ends_at->lte(now()->addDays(14))) {
                    $trialsEnding[] = $row;
                }
            }

            $lines[] = $row;
        }

        usort($lines, function ($a, $b) {
            $cmp = $b['mrr_contribution'] <=> $a['mrr_contribution'];
            if ($cmp !== 0) {
                return $cmp;
            }

            return strcmp($a['legal_name'], $b['legal_name']);
        });

        usort($trialsEnding, fn ($a, $b) => ($a['trial_days_left'] ?? 999) <=> ($b['trial_days_left'] ?? 999));

        $planMix = array_values(array_map(function (array $p) {
            $p['mrr'] = round($p['mrr'], 2);
            $p['pipeline_mrr'] = round($p['pipeline_mrr'], 2);
            $p['monthly_price'] = round($p['monthly_price'], 2);

            return $p;
        }, $byPlan));
        usort($planMix, fn ($a, $b) => $b['mrr'] <=> $a['mrr']);

        $total = $snapshot->count();
        $trialCount = $byStatus['trial'];
        $conversionRate = ($paying + $trialCount) > 0
            ? round(($paying / max($paying + $trialCount, 1)) * 100, 1)
            : 0.0;

        $trend = $this->startsTrend($from, $to, $tenant?->id, $planCode !== '' ? $planCode : null);

        $newInPeriod = $starts->count();
        $newPayingInPeriod = 0;
        $newTrialInPeriod = 0;
        $newMrrInPeriod = 0.0;
        foreach ($starts as $t) {
            $st = $t->status instanceof TenantStatus ? $t->status->value : (string) $t->status;
            $price = $this->monthlyPrice($t->plan);
            if (in_array($st, ['active', 'past_due'], true)) {
                $newPayingInPeriod++;
                $newMrrInPeriod += $price;
            } elseif ($st === 'trial') {
                $newTrialInPeriod++;
            }
        }

        $plans = Plan::query()->where('is_active', true)->orderBy('name')->get(['code', 'name'])
            ->map(fn (Plan $p) => ['code' => $p->code, 'name' => $p->name])
            ->values()
            ->all();

        $mrrRounded = round($mrr, 2);

        return ApiResponse::success([
            'filters' => [
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
                'status' => $statusFilter !== '' ? $statusFilter : null,
                'plan_code' => $planCode !== '' ? $planCode : null,
                'tenant_uuid' => $tenant?->uuid,
            ],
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
            'summary' => [
                'subscriptions_total' => $total,
                'paying' => $paying,
                'trial' => $trialCount,
                'past_due' => $byStatus['past_due'],
                'suspended' => $byStatus['suspended'],
                'cancelled' => $byStatus['cancelled'],
                'archived' => $byStatus['archived'],
                'mrr' => $mrrRounded,
                'arr' => round($mrrRounded * 12, 2),
                'arpu' => $paying > 0 ? round($mrrRounded / $paying, 2) : 0.0,
                'pipeline_mrr' => round($pipeline, 2),
                'at_risk_mrr' => round($atRisk, 2),
                'churned_capacity_mrr' => round($churnedCapacity, 2),
                'conversion_rate' => $conversionRate,
                'trials_ending_soon' => count($trialsEnding),
                'new_in_period' => $newInPeriod,
                'new_paying_in_period' => $newPayingInPeriod,
                'new_trial_in_period' => $newTrialInPeriod,
                'new_mrr_in_period' => round($newMrrInPeriod, 2),
                'by_status' => $byStatus,
            ],
            'by_plan' => $planMix,
            'trend' => $trend,
            'trials_ending' => array_slice($trialsEnding, 0, 20),
            'lines' => $lines,
            'plans' => $plans,
            'statuses' => array_keys($byStatus),
            'generated_at' => now()->toIso8601String(),
        ]);
    }

    /**
     * @return list<array{period: string, label: string, starts: int, paying: int, trial: int, new_mrr: float}>
     */
    protected function startsTrend(Carbon $from, Carbon $to, ?int $tenantId, ?string $planCode): array
    {
        $cursor = $from->copy()->startOfMonth();
        $end = $to->copy()->startOfMonth();
        $buckets = [];

        while ($cursor->lte($end)) {
            $key = $cursor->format('Y-m');
            $buckets[$key] = [
                'period' => $key,
                'label' => $cursor->format('M Y'),
                'starts' => 0,
                'paying' => 0,
                'trial' => 0,
                'new_mrr' => 0.0,
            ];
            $cursor->addMonth();
        }

        $q = Tenant::query()->with('plan')->whereBetween('created_at', [$from, $to]);
        if ($tenantId) {
            $q->where('id', $tenantId);
        }
        if ($planCode) {
            $q->whereHas('plan', fn ($p) => $p->where('code', $planCode));
        }

        foreach ($q->get() as $t) {
            if (! $t->created_at) {
                continue;
            }
            $key = $t->created_at->format('Y-m');
            if (! isset($buckets[$key])) {
                continue;
            }
            $st = $t->status instanceof TenantStatus ? $t->status->value : (string) $t->status;
            $price = $this->monthlyPrice($t->plan);
            $buckets[$key]['starts']++;
            if (in_array($st, ['active', 'past_due'], true)) {
                $buckets[$key]['paying']++;
                $buckets[$key]['new_mrr'] += $price;
            } elseif ($st === 'trial') {
                $buckets[$key]['trial']++;
            }
        }

        return array_values(array_map(function (array $b) {
            $b['new_mrr'] = round($b['new_mrr'], 2);

            return $b;
        }, $buckets));
    }

    protected function parseDate(mixed $value, string $fallback): Carbon
    {
        if (is_string($value) && $value !== '') {
            try {
                return Carbon::parse($value);
            } catch (\Throwable) {
                // fall through
            }
        }

        return Carbon::parse($fallback);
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
