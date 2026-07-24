<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Identity\Models\StaffUser;
use App\Domain\Organization\Models\Branch;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Enums\TenantStatus;
use App\Domain\Tenancy\Models\Plan;
use App\Domain\Tenancy\Models\Tenant;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AnalyticsController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $tenant = $this->resolveTenantFilter($request);

        $tenantQuery = Tenant::query()->with('plan');
        if ($tenant) {
            $tenantQuery->where('id', $tenant->id);
        }

        $tenants = (clone $tenantQuery)->orderBy('legal_name')->get();
        $total = $tenants->count();

        $byStatus = $tenants
            ->groupBy(fn (Tenant $t) => $t->status instanceof TenantStatus ? $t->status->value : (string) $t->status)
            ->map->count()
            ->all();

        $active = (int) ($byStatus['active'] ?? 0);
        $trial = (int) ($byStatus['trial'] ?? 0);
        $suspended = (int) ($byStatus['suspended'] ?? 0);
        $pastDue = (int) ($byStatus['past_due'] ?? 0);

        $branchQuery = Branch::query()->withoutGlobalScopes();
        $staffQuery = StaffUser::query()->withoutGlobalScopes();
        if ($tenant) {
            $branchQuery->where('tenant_id', $tenant->id);
            $staffQuery->where('tenant_id', $tenant->id);
        }
        $branches = $branchQuery->count();
        $staffUsers = $staffQuery->count();

        $plansActive = Plan::query()->where('is_active', true)->count();

        $planMix = $tenants
            ->groupBy(fn (Tenant $t) => $t->plan?->code ?: 'unassigned')
            ->map(function ($group, $code) use ($total) {
                /** @var \Illuminate\Support\Collection<int, Tenant> $group */
                $first = $group->first();
                $count = $group->count();

                return [
                    'code' => (string) $code,
                    'name' => $first?->plan?->name ?: 'Unassigned',
                    'garages' => $count,
                    'pct' => $total > 0 ? round(($count / $total) * 100, 1) : 0.0,
                ];
            })
            ->values()
            ->sortByDesc('garages')
            ->values()
            ->all();

        $statusMix = collect($byStatus)
            ->map(fn ($count, $status) => [
                'status' => (string) $status,
                'garages' => (int) $count,
                'pct' => $total > 0 ? round(($count / $total) * 100, 1) : 0.0,
            ])
            ->values()
            ->sortByDesc('garages')
            ->values()
            ->all();

        $growth = $this->growthSeries($tenant);

        $now = now();
        $trialRows = $tenants->filter(
            fn (Tenant $t) => ($t->status instanceof TenantStatus ? $t->status->value : (string) $t->status) === 'trial'
        );
        $ending7 = $trialRows->filter(function (Tenant $t) use ($now) {
            return $t->trial_ends_at && $t->trial_ends_at->between($now, $now->copy()->addDays(7));
        })->count();
        $expiredTrials = $trialRows->filter(function (Tenant $t) use ($now) {
            return $t->trial_ends_at && $t->trial_ends_at->lt($now);
        })->count();

        $watchlist = $trialRows
            ->sortBy(fn (Tenant $t) => $t->trial_ends_at?->timestamp ?? PHP_INT_MAX)
            ->take(8)
            ->map(fn (Tenant $t) => [
                'uuid' => $t->uuid,
                'slug' => $t->slug,
                'legal_name' => $t->legal_name,
                'plan' => $t->plan?->name,
                'trial_ends_at' => optional($t->trial_ends_at)?->toIso8601String(),
                'status' => $t->status instanceof TenantStatus ? $t->status->value : (string) $t->status,
            ])
            ->values()
            ->all();

        $byTimezone = $tenants
            ->groupBy(fn (Tenant $t) => $t->timezone ?: 'UTC')
            ->map(fn ($g, $tz) => ['timezone' => (string) $tz, 'garages' => $g->count()])
            ->values()
            ->sortByDesc('garages')
            ->take(8)
            ->values()
            ->all();

        $byCurrency = $tenants
            ->groupBy(fn (Tenant $t) => strtoupper($t->currency_code ?: 'INR'))
            ->map(fn ($g, $c) => ['currency' => (string) $c, 'garages' => $g->count()])
            ->values()
            ->sortByDesc('garages')
            ->take(8)
            ->values()
            ->all();

        $convertedBase = max($active + $suspended + $pastDue, 0);
        $activationRate = $total > 0 ? round(($active / $total) * 100, 1) : 0.0;
        $trialShare = $total > 0 ? round(($trial / $total) * 100, 1) : 0.0;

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
                'garages_total' => $total,
                'garages_active' => $active,
                'garages_trial' => $trial,
                'garages_suspended' => $suspended,
                'garages_past_due' => $pastDue,
                'activation_rate' => $activationRate,
                'trial_share' => $trialShare,
                'converted_base' => $convertedBase,
                'branches' => $branches,
                'staff_users' => $staffUsers,
                'avg_branches_per_garage' => $total > 0 ? round($branches / $total, 2) : 0.0,
                'avg_staff_per_garage' => $total > 0 ? round($staffUsers / $total, 2) : 0.0,
                'plans_active' => $plansActive,
            ],
            'status_mix' => $statusMix,
            'plan_mix' => $planMix,
            'growth' => $growth,
            'trials' => [
                'active' => $trial,
                'ending_7_days' => $ending7,
                'expired' => $expiredTrials,
                'watchlist' => $watchlist,
            ],
            'footprint' => [
                'by_timezone' => $byTimezone,
                'by_currency' => $byCurrency,
            ],
            'generated_at' => $now->toIso8601String(),
        ]);
    }

    /**
     * @return list<array{period: string, label: string, garages: int}>
     */
    protected function growthSeries(?Tenant $tenant): array
    {
        $start = now()->startOfMonth()->subMonths(11);
        $driver = DB::connection()->getDriverName();
        $periodExpr = $driver === 'sqlite'
            ? "strftime('%Y-%m', created_at)"
            : "DATE_FORMAT(created_at, '%Y-%m')";

        $query = Tenant::query()
            ->selectRaw("{$periodExpr} as period")
            ->selectRaw('COUNT(*) as total')
            ->where('created_at', '>=', $start)
            ->groupBy('period')
            ->orderBy('period');

        if ($tenant) {
            $query->where('id', $tenant->id);
        }

        $rows = $query->get()->keyBy('period');

        $series = [];
        for ($i = 0; $i < 12; $i++) {
            $month = $start->copy()->addMonths($i);
            $key = $month->format('Y-m');
            $series[] = [
                'period' => $key,
                'label' => $month->format('M Y'),
                'garages' => (int) ($rows[$key]->total ?? 0),
            ];
        }

        return $series;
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
