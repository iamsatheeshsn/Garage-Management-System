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

class TenantReportController extends Controller
{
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
        $q = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $tenant = $this->resolveTenantFilter($request);

        $base = Tenant::query()->with(['plan'])->withCount('branches');
        if ($tenant) {
            $base->where('id', $tenant->id);
        }

        $snapshotQuery = (clone $base);
        if ($statusFilter !== '') {
            $snapshotQuery->where('status', $statusFilter);
        }
        if ($planCode !== '') {
            $snapshotQuery->whereHas('plan', fn ($p) => $p->where('code', $planCode));
        }
        if ($q !== '') {
            $term = '%'.$q.'%';
            $snapshotQuery->where(function ($w) use ($term) {
                $w->where('slug', 'like', $term)
                    ->orWhere('legal_name', 'like', $term)
                    ->orWhere('trade_name', 'like', $term);
            });
        }

        $snapshot = $snapshotQuery->orderBy('legal_name')->get();

        $byStatus = [
            'active' => 0,
            'trial' => 0,
            'past_due' => 0,
            'suspended' => 0,
            'cancelled' => 0,
            'archived' => 0,
        ];
        $byPlan = [];
        $lines = [];
        $trialsEnding = [];
        $branchTotal = 0;
        $withBranches = 0;
        $withoutBranches = 0;

        foreach ($snapshot as $t) {
            $st = $t->status instanceof TenantStatus ? $t->status->value : (string) $t->status;
            if (isset($byStatus[$st])) {
                $byStatus[$st]++;
            }

            $planCodeRow = $t->plan?->code ?: 'unassigned';
            $planName = $t->plan?->name ?: 'Unassigned';
            if (! isset($byPlan[$planCodeRow])) {
                $byPlan[$planCodeRow] = [
                    'code' => $planCodeRow,
                    'name' => $planName,
                    'garages' => 0,
                    'branches' => 0,
                    'active' => 0,
                    'trial' => 0,
                ];
            }
            $byPlan[$planCodeRow]['garages']++;
            $branches = (int) ($t->branches_count ?? 0);
            $byPlan[$planCodeRow]['branches'] += $branches;
            if ($st === 'active') {
                $byPlan[$planCodeRow]['active']++;
            } elseif ($st === 'trial') {
                $byPlan[$planCodeRow]['trial']++;
            }

            $branchTotal += $branches;
            if ($branches > 0) {
                $withBranches++;
            } else {
                $withoutBranches++;
            }

            $row = [
                'uuid' => $t->uuid,
                'slug' => $t->slug,
                'legal_name' => $t->legal_name,
                'trade_name' => $t->trade_name,
                'status' => $st,
                'plan' => $planName,
                'plan_code' => $planCodeRow === 'unassigned' ? null : $planCodeRow,
                'timezone' => $t->timezone,
                'currency_code' => strtoupper((string) ($t->currency_code ?: 'INR')),
                'branches_count' => $branches,
                'trial_ends_at' => optional($t->trial_ends_at)?->toIso8601String(),
                'suspended_at' => optional($t->suspended_at)?->toIso8601String(),
                'created_at' => optional($t->created_at)?->toIso8601String(),
                'trial_days_left' => null,
            ];

            if ($st === 'trial' && $t->trial_ends_at) {
                $row['trial_days_left'] = (int) now()->startOfDay()->diffInDays($t->trial_ends_at->copy()->startOfDay(), false);
                if ($t->trial_ends_at->lte(now()->addDays(14))) {
                    $trialsEnding[] = $row;
                }
            }

            $lines[] = $row;
        }

        usort($trialsEnding, fn ($a, $b) => ($a['trial_days_left'] ?? 999) <=> ($b['trial_days_left'] ?? 999));

        $planMix = array_values($byPlan);
        usort($planMix, fn ($a, $b) => $b['garages'] <=> $a['garages']);

        $trend = $this->signupTrend($from, $to, $tenant?->id, $planCode !== '' ? $planCode : null);

        $newInPeriod = Tenant::query()
            ->when($tenant, fn ($q) => $q->where('id', $tenant->id))
            ->when($planCode !== '', fn ($q) => $q->whereHas('plan', fn ($p) => $p->where('code', $planCode)))
            ->whereBetween('created_at', [$from, $to])
            ->count();

        $accessible = $byStatus['active'] + $byStatus['trial'] + $byStatus['past_due'];
        $occupancyRate = count($lines) > 0
            ? round(($accessible / count($lines)) * 100, 1)
            : 0.0;

        $plans = Plan::query()->where('is_active', true)->orderBy('name')->get(['code', 'name'])
            ->map(fn (Plan $p) => ['code' => $p->code, 'name' => $p->name])
            ->values()
            ->all();

        return ApiResponse::success([
            'filters' => [
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
                'status' => $statusFilter !== '' ? $statusFilter : null,
                'plan_code' => $planCode !== '' ? $planCode : null,
                'q' => $q !== '' ? $q : null,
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
            'summary' => [
                'garages_total' => count($lines),
                'active' => $byStatus['active'],
                'trial' => $byStatus['trial'],
                'past_due' => $byStatus['past_due'],
                'suspended' => $byStatus['suspended'],
                'cancelled' => $byStatus['cancelled'],
                'archived' => $byStatus['archived'],
                'accessible' => $accessible,
                'occupancy_rate' => $occupancyRate,
                'branches_total' => $branchTotal,
                'garages_with_branches' => $withBranches,
                'garages_without_branches' => $withoutBranches,
                'avg_branches' => count($lines) > 0 ? round($branchTotal / count($lines), 2) : 0.0,
                'trials_ending_soon' => count($trialsEnding),
                'new_in_period' => $newInPeriod,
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
     * @return list<array{period: string, label: string, signups: int, active: int, trial: int}>
     */
    protected function signupTrend(Carbon $from, Carbon $to, ?int $tenantId, ?string $planCode): array
    {
        $cursor = $from->copy()->startOfMonth();
        $end = $to->copy()->startOfMonth();
        $buckets = [];

        while ($cursor->lte($end)) {
            $key = $cursor->format('Y-m');
            $buckets[$key] = [
                'period' => $key,
                'label' => $cursor->format('M Y'),
                'signups' => 0,
                'active' => 0,
                'trial' => 0,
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
            $buckets[$key]['signups']++;
            if ($st === 'active') {
                $buckets[$key]['active']++;
            } elseif ($st === 'trial') {
                $buckets[$key]['trial']++;
            }
        }

        return array_values($buckets);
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

    protected function resolveTenantFilter(Request $request): ?Tenant
    {
        $uuid = $request->query('tenant_uuid');
        if (! is_string($uuid) || $uuid === '') {
            return null;
        }

        return Tenant::query()->where('uuid', $uuid)->first();
    }
}
