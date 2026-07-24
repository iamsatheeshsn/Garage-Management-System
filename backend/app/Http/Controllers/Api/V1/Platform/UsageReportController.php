<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Crm\Models\Customer;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Organization\Models\Branch;
use App\Domain\Scheduling\Models\Appointment;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Enums\TenantStatus;
use App\Domain\Tenancy\Models\Plan;
use App\Domain\Tenancy\Models\Tenant;
use App\Domain\Vehicle\Models\Vehicle;
use App\Domain\WorkOrder\Models\WorkOrder;
use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class UsageReportController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $from = $this->parseDate($request->query('from'), now()->startOfMonth()->subMonths(2)->toDateString());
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
        $overLimitOnly = $request->boolean('over_limit');
        $tenant = $this->resolveTenantFilter($request);

        $tenantQuery = Tenant::query()->with('plan');
        if ($tenant) {
            $tenantQuery->where('id', $tenant->id);
        }
        if ($statusFilter !== '') {
            $tenantQuery->where('status', $statusFilter);
        }
        if ($planCode !== '') {
            $tenantQuery->whereHas('plan', fn ($p) => $p->where('code', $planCode));
        }
        if ($q !== '') {
            $term = '%'.$q.'%';
            $tenantQuery->where(function ($w) use ($term) {
                $w->where('slug', 'like', $term)
                    ->orWhere('legal_name', 'like', $term)
                    ->orWhere('trade_name', 'like', $term);
            });
        }

        $tenants = $tenantQuery->orderBy('legal_name')->get();
        $ids = $tenants->pluck('id')->all();

        $branchCounts = $this->countByTenant(Branch::class, $ids);
        $staffCounts = $this->countByTenant(StaffUser::class, $ids);
        $customerCounts = $this->countByTenant(Customer::class, $ids);
        $vehicleCounts = $this->countByTenant(Vehicle::class, $ids);
        $workOrderCounts = $this->countByTenant(WorkOrder::class, $ids);
        $workOrdersInPeriod = $this->countByTenantInRange(WorkOrder::class, $ids, $from, $to);
        $appointmentsInPeriod = $this->countByTenantInRange(Appointment::class, $ids, $from, $to, 'scheduled_start');

        $lines = [];
        $nearSeat = 0;
        $overSeat = 0;
        $nearBranch = 0;
        $overBranch = 0;
        $sumBranches = 0;
        $sumStaff = 0;
        $sumCustomers = 0;
        $sumVehicles = 0;
        $sumWo = 0;
        $sumWoPeriod = 0;
        $sumApptPeriod = 0;
        $byPlan = [];

        foreach ($tenants as $t) {
            $st = $t->status instanceof TenantStatus ? $t->status->value : (string) $t->status;
            $maxBranches = (int) ($t->plan?->max_branches ?: 0);
            $maxUsers = (int) ($t->plan?->max_users ?: 0);
            $maxStorage = (int) ($t->plan?->max_storage_mb ?: 0);

            $branches = (int) ($branchCounts[$t->id] ?? 0);
            $staff = (int) ($staffCounts[$t->id] ?? 0);
            $customers = (int) ($customerCounts[$t->id] ?? 0);
            $vehicles = (int) ($vehicleCounts[$t->id] ?? 0);
            $workOrders = (int) ($workOrderCounts[$t->id] ?? 0);
            $woPeriod = (int) ($workOrdersInPeriod[$t->id] ?? 0);
            $apptPeriod = (int) ($appointmentsInPeriod[$t->id] ?? 0);

            $branchPct = $maxBranches > 0 ? round(($branches / $maxBranches) * 100, 1) : null;
            $seatPct = $maxUsers > 0 ? round(($staff / $maxUsers) * 100, 1) : null;

            $branchOver = $maxBranches > 0 && $branches > $maxBranches;
            $seatOver = $maxUsers > 0 && $staff > $maxUsers;
            $branchNear = ! $branchOver && $branchPct !== null && $branchPct >= 80;
            $seatNear = ! $seatOver && $seatPct !== null && $seatPct >= 80;

            if ($overLimitOnly && ! $branchOver && ! $seatOver && ! $branchNear && ! $seatNear) {
                continue;
            }

            if ($branchOver) {
                $overBranch++;
            } elseif ($branchNear) {
                $nearBranch++;
            }
            if ($seatOver) {
                $overSeat++;
            } elseif ($seatNear) {
                $nearSeat++;
            }

            $sumBranches += $branches;
            $sumStaff += $staff;
            $sumCustomers += $customers;
            $sumVehicles += $vehicles;
            $sumWo += $workOrders;
            $sumWoPeriod += $woPeriod;
            $sumApptPeriod += $apptPeriod;

            $planCodeRow = $t->plan?->code ?: 'unassigned';
            $planName = $t->plan?->name ?: 'Unassigned';
            if (! isset($byPlan[$planCodeRow])) {
                $byPlan[$planCodeRow] = [
                    'code' => $planCodeRow,
                    'name' => $planName,
                    'garages' => 0,
                    'branches' => 0,
                    'staff' => 0,
                    'customers' => 0,
                    'vehicles' => 0,
                    'work_orders' => 0,
                    'work_orders_period' => 0,
                    'over_limit' => 0,
                ];
            }
            $byPlan[$planCodeRow]['garages']++;
            $byPlan[$planCodeRow]['branches'] += $branches;
            $byPlan[$planCodeRow]['staff'] += $staff;
            $byPlan[$planCodeRow]['customers'] += $customers;
            $byPlan[$planCodeRow]['vehicles'] += $vehicles;
            $byPlan[$planCodeRow]['work_orders'] += $workOrders;
            $byPlan[$planCodeRow]['work_orders_period'] += $woPeriod;
            if ($branchOver || $seatOver) {
                $byPlan[$planCodeRow]['over_limit']++;
            }

            $lines[] = [
                'uuid' => $t->uuid,
                'slug' => $t->slug,
                'legal_name' => $t->legal_name,
                'status' => $st,
                'plan' => $planName,
                'plan_code' => $planCodeRow === 'unassigned' ? null : $planCodeRow,
                'branches_used' => $branches,
                'branches_max' => $maxBranches ?: null,
                'branches_pct' => $branchPct,
                'staff_used' => $staff,
                'staff_max' => $maxUsers ?: null,
                'staff_pct' => $seatPct,
                'storage_max_mb' => $maxStorage ?: null,
                'customers' => $customers,
                'vehicles' => $vehicles,
                'work_orders' => $workOrders,
                'work_orders_period' => $woPeriod,
                'appointments_period' => $apptPeriod,
                'over_branch_limit' => $branchOver,
                'over_seat_limit' => $seatOver,
                'near_branch_limit' => $branchNear,
                'near_seat_limit' => $seatNear,
                'health' => $branchOver || $seatOver ? 'over' : ($branchNear || $seatNear ? 'watch' : 'ok'),
            ];
        }

        usort($lines, function ($a, $b) {
            $rank = ['over' => 0, 'watch' => 1, 'ok' => 2];
            $cmp = ($rank[$a['health']] ?? 9) <=> ($rank[$b['health']] ?? 9);
            if ($cmp !== 0) {
                return $cmp;
            }

            return strcmp($a['legal_name'], $b['legal_name']);
        });

        $planMix = array_values($byPlan);
        usort($planMix, fn ($a, $b) => $b['work_orders_period'] <=> $a['work_orders_period']);

        $activityTrend = $this->activityTrend($from, $to, $ids);

        $plans = Plan::query()->where('is_active', true)->orderBy('name')->get(['code', 'name'])
            ->map(fn (Plan $p) => ['code' => $p->code, 'name' => $p->name])
            ->values()
            ->all();

        $garageCount = count($lines);

        return ApiResponse::success([
            'filters' => [
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
                'status' => $statusFilter !== '' ? $statusFilter : null,
                'plan_code' => $planCode !== '' ? $planCode : null,
                'q' => $q !== '' ? $q : null,
                'over_limit' => $overLimitOnly,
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
                'garages' => $garageCount,
                'branches' => $sumBranches,
                'staff' => $sumStaff,
                'customers' => $sumCustomers,
                'vehicles' => $sumVehicles,
                'work_orders' => $sumWo,
                'work_orders_period' => $sumWoPeriod,
                'appointments_period' => $sumApptPeriod,
                'avg_staff_per_garage' => $garageCount > 0 ? round($sumStaff / $garageCount, 2) : 0.0,
                'avg_branches_per_garage' => $garageCount > 0 ? round($sumBranches / $garageCount, 2) : 0.0,
                'over_seat_limit' => $overSeat,
                'near_seat_limit' => $nearSeat,
                'over_branch_limit' => $overBranch,
                'near_branch_limit' => $nearBranch,
                'capacity_alerts' => $overSeat + $nearSeat + $overBranch + $nearBranch,
            ],
            'by_plan' => $planMix,
            'trend' => $activityTrend,
            'lines' => $lines,
            'plans' => $plans,
            'statuses' => ['active', 'trial', 'past_due', 'suspended', 'cancelled', 'archived'],
            'generated_at' => now()->toIso8601String(),
        ]);
    }

    /**
     * @param  class-string  $modelClass
     * @param  list<int>  $tenantIds
     * @return array<int, int>
     */
    protected function countByTenant(string $modelClass, array $tenantIds): array
    {
        if ($tenantIds === []) {
            return [];
        }

        return $modelClass::query()
            ->withoutGlobalScopes()
            ->whereIn('tenant_id', $tenantIds)
            ->select('tenant_id', DB::raw('COUNT(*) as aggregate'))
            ->groupBy('tenant_id')
            ->pluck('aggregate', 'tenant_id')
            ->map(fn ($v) => (int) $v)
            ->all();
    }

    /**
     * @param  class-string  $modelClass
     * @param  list<int>  $tenantIds
     * @return array<int, int>
     */
    protected function countByTenantInRange(
        string $modelClass,
        array $tenantIds,
        Carbon $from,
        Carbon $to,
        string $dateColumn = 'created_at',
    ): array {
        if ($tenantIds === []) {
            return [];
        }

        return $modelClass::query()
            ->withoutGlobalScopes()
            ->whereIn('tenant_id', $tenantIds)
            ->whereBetween($dateColumn, [$from, $to])
            ->select('tenant_id', DB::raw('COUNT(*) as aggregate'))
            ->groupBy('tenant_id')
            ->pluck('aggregate', 'tenant_id')
            ->map(fn ($v) => (int) $v)
            ->all();
    }

    /**
     * @param  list<int>  $tenantIds
     * @return list<array{period: string, label: string, work_orders: int, appointments: int}>
     */
    protected function activityTrend(Carbon $from, Carbon $to, array $tenantIds): array
    {
        $cursor = $from->copy()->startOfMonth();
        $end = $to->copy()->startOfMonth();
        $buckets = [];

        while ($cursor->lte($end)) {
            $key = $cursor->format('Y-m');
            $buckets[$key] = [
                'period' => $key,
                'label' => $cursor->format('M Y'),
                'work_orders' => 0,
                'appointments' => 0,
            ];
            $cursor->addMonth();
        }

        if ($tenantIds === []) {
            return array_values($buckets);
        }

        $woRows = WorkOrder::query()
            ->withoutGlobalScopes()
            ->whereIn('tenant_id', $tenantIds)
            ->whereBetween('created_at', [$from, $to])
            ->select(DB::raw("DATE_FORMAT(created_at, '%Y-%m') as period"), DB::raw('COUNT(*) as aggregate'))
            ->groupBy('period')
            ->pluck('aggregate', 'period');

        foreach ($woRows as $period => $count) {
            if (isset($buckets[$period])) {
                $buckets[$period]['work_orders'] = (int) $count;
            }
        }

        $apptRows = Appointment::query()
            ->withoutGlobalScopes()
            ->whereIn('tenant_id', $tenantIds)
            ->whereBetween('scheduled_start', [$from, $to])
            ->select(DB::raw("DATE_FORMAT(scheduled_start, '%Y-%m') as period"), DB::raw('COUNT(*) as aggregate'))
            ->groupBy('period')
            ->pluck('aggregate', 'period');

        foreach ($apptRows as $period => $count) {
            if (isset($buckets[$period])) {
                $buckets[$period]['appointments'] = (int) $count;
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
