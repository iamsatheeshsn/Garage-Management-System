<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Identity\Models\PlatformUser;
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
use Throwable;

class DashboardController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $tenant = $this->resolveTenantFilter($request);

        $tenantQuery = Tenant::query();
        if ($tenant) {
            $tenantQuery->where('id', $tenant->id);
        }

        $byStatus = (clone $tenantQuery)
            ->select('status', DB::raw('COUNT(*) as total'))
            ->groupBy('status')
            ->get()
            ->mapWithKeys(function ($row) {
                $status = $row->status instanceof TenantStatus
                    ? $row->status->value
                    : (string) $row->status;

                return [$status => (int) $row->total];
            })
            ->all();

        $plans = Plan::query()->where('is_active', true)->count();

        $branchQuery = Branch::query()->withoutGlobalScopes();
        $staffQuery = StaffUser::query()->withoutGlobalScopes();
        if ($tenant) {
            $branchQuery->where('tenant_id', $tenant->id);
            $staffQuery->where('tenant_id', $tenant->id);
        }
        $branches = $branchQuery->count();
        $staffUsers = $staffQuery->count();
        $platformUsers = PlatformUser::query()->count();

        $recentQuery = Tenant::query()->with('plan')->orderByDesc('id');
        if ($tenant) {
            $recentQuery->where('id', $tenant->id);
        }
        $recent = $recentQuery
            ->limit($tenant ? 1 : 8)
            ->get()
            ->map(fn (Tenant $t) => [
                'uuid' => $t->uuid,
                'slug' => $t->slug,
                'legal_name' => $t->legal_name,
                'status' => $t->status instanceof TenantStatus ? $t->status->value : (string) $t->status,
                'plan' => $t->plan?->name,
                'trial_ends_at' => optional($t->trial_ends_at)?->toIso8601String(),
                'created_at' => optional($t->created_at)?->toIso8601String(),
            ])
            ->values()
            ->all();

        $trialsQuery = Tenant::query()
            ->where('status', TenantStatus::Trial->value)
            ->orderBy('trial_ends_at');
        if ($tenant) {
            $trialsQuery->where('id', $tenant->id);
        }
        $trials = $trialsQuery
            ->limit(10)
            ->get(['uuid', 'slug', 'legal_name', 'trial_ends_at', 'status'])
            ->map(fn (Tenant $t) => [
                'uuid' => $t->uuid,
                'slug' => $t->slug,
                'legal_name' => $t->legal_name,
                'status' => $t->status instanceof TenantStatus ? $t->status->value : (string) $t->status,
                'trial_ends_at' => optional($t->trial_ends_at)?->toIso8601String(),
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
            'kpis' => [
                'tenants_total' => (int) array_sum($byStatus),
                'tenants_active' => (int) ($byStatus['active'] ?? 0),
                'tenants_trial' => (int) ($byStatus['trial'] ?? 0),
                'tenants_suspended' => (int) ($byStatus['suspended'] ?? 0),
                'plans' => $plans,
                'branches' => $branches,
                'staff_users' => $staffUsers,
                'platform_users' => $platformUsers,
            ],
            'tenants_by_status' => $byStatus,
            'recent_tenants' => $recent,
            'trial_accounts' => $trials,
            'health' => $this->healthSnapshot(),
        ]);
    }

    protected function resolveTenantFilter(Request $request): ?Tenant
    {
        $uuid = $request->query('tenant_uuid');
        if (! is_string($uuid) || $uuid === '') {
            return null;
        }

        return Tenant::query()->where('uuid', $uuid)->first();
    }

    /**
     * @return array{api: string, database: string, queue: string, checked_at: string}
     */
    protected function healthSnapshot(): array
    {
        $database = 'ok';
        try {
            DB::connection()->getPdo();
            DB::select('select 1');
        } catch (Throwable) {
            $database = 'error';
        }

        return [
            'api' => 'ok',
            'database' => $database,
            'queue' => (string) config('queue.default', 'sync'),
            'checked_at' => now()->toIso8601String(),
        ];
    }
}
