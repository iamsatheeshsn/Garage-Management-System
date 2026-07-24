<?php

namespace App\Http\Controllers\Api\V1\Customer;

use App\Domain\Organization\Enums\BranchStatus;
use App\Domain\Organization\Models\Branch;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

class BranchDirectoryController extends Controller
{
    public function index(TenantContext $ctx): JsonResponse
    {
        $branches = Branch::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())
            ->where('status', BranchStatus::Active)
            ->orderBy('name')
            ->get()
            ->map(fn (Branch $b) => [
                'uuid' => $b->uuid,
                'code' => $b->code,
                'name' => $b->name,
                'city' => $b->city,
                'phone' => $b->phone,
            ]);

        return ApiResponse::success($branches);
    }
}
