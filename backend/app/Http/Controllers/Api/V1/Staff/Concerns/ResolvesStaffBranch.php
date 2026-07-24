<?php

namespace App\Http\Controllers\Api\V1\Staff\Concerns;

use App\Domain\Identity\Models\StaffUser;
use App\Domain\Organization\Services\BranchContext;
use App\Domain\Shared\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

trait ResolvesStaffBranch
{
    protected function requireBranchId(?StaffUser $user = null): int|JsonResponse
    {
        $branchId = app(BranchContext::class)->id() ?? $user?->default_branch_id;

        if (! $branchId) {
            return ApiResponse::error(
                'Branch context required. Send X-Branch-Id or set a default branch.',
                'BRANCH_REQUIRED',
                422
            );
        }

        return (int) $branchId;
    }
}
