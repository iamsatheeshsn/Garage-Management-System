<?php

namespace App\Domain\Tenancy\Services;

use App\Domain\Identity\Models\StaffUser;
use App\Domain\Organization\Models\Branch;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Models\Tenant;
use Illuminate\Http\JsonResponse;

class PlanLimitService
{
    public function assertCanAddBranch(Tenant $tenant): ?JsonResponse
    {
        $tenant->loadMissing('plan');
        $count = Branch::query()->withoutGlobalScopes()->where('tenant_id', $tenant->id)->count();

        if ($count >= $tenant->plan->max_branches) {
            return ApiResponse::error(
                'Branch limit reached for the current plan.',
                'PLAN_BRANCH_LIMIT',
                422
            );
        }

        return null;
    }

    public function assertCanAddStaffUser(Tenant $tenant): ?JsonResponse
    {
        $tenant->loadMissing('plan');
        $count = StaffUser::query()->withoutGlobalScopes()->where('tenant_id', $tenant->id)->count();

        if ($count >= $tenant->plan->max_users) {
            return ApiResponse::error(
                'User seat limit reached for the current plan.',
                'PLAN_USER_LIMIT',
                422
            );
        }

        return null;
    }

    public function usage(Tenant $tenant): array
    {
        $tenant->loadMissing('plan');

        $branches = Branch::query()->withoutGlobalScopes()->where('tenant_id', $tenant->id)->count();
        $users = StaffUser::query()->withoutGlobalScopes()->where('tenant_id', $tenant->id)->count();

        return [
            'branches' => [
                'used' => $branches,
                'max' => $tenant->plan->max_branches,
                'warning' => $branches / max($tenant->plan->max_branches, 1) >= 0.8,
            ],
            'users' => [
                'used' => $users,
                'max' => $tenant->plan->max_users,
                'warning' => $users / max($tenant->plan->max_users, 1) >= 0.8,
            ],
            'storage_mb' => [
                'max' => $tenant->plan->max_storage_mb,
            ],
        ];
    }
}
