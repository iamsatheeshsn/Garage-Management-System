<?php

namespace App\Http\Middleware;

use App\Domain\Identity\Models\StaffUser;
use App\Domain\Identity\Services\RbacService;
use App\Domain\Organization\Models\Branch;
use App\Domain\Organization\Services\BranchContext;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class SetBranchContext
{
    public function __construct(
        protected TenantContext $tenantContext,
        protected BranchContext $branchContext
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        $header = config('gms.branch.header', 'X-Branch-Id');
        $raw = $request->headers->get($header);
        $tenant = $this->tenantContext->require();
        $user = $request->user();

        if ($raw === null || $raw === '') {
            // Branch-scoped staff: fall back to default / primary assigned branch.
            if ($user instanceof StaffUser) {
                $rbac = app(RbacService::class);
                if (! $rbac->canAccessAllBranches($user)) {
                    $branch = $user->defaultBranch()->withoutGlobalScopes()->first()
                        ?? $user->branches()->withoutGlobalScopes()->first();

                    if ($branch === null) {
                        return ApiResponse::error(
                            'No branch assigned. Contact your Tenant Owner.',
                            'BRANCH_REQUIRED',
                            422
                        );
                    }

                    $this->branchContext->set($branch);
                    $request->attributes->set('branch', $branch);
                }
            }

            return $next($request);
        }

        $branch = Branch::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->where(function ($query) use ($raw) {
                if (ctype_digit((string) $raw)) {
                    $query->where('id', (int) $raw);
                } else {
                    $query->where('uuid', $raw);
                }
            })
            ->first();

        if ($branch === null) {
            return ApiResponse::error(
                'Branch not found for this tenant.',
                'BRANCH_NOT_FOUND',
                404
            );
        }

        if ($user instanceof StaffUser) {
            $rbac = app(RbacService::class);
            if (! $rbac->canAccessBranch($user, (int) $branch->id)) {
                return ApiResponse::error(
                    'You do not have access to this branch.',
                    'BRANCH_FORBIDDEN',
                    403
                );
            }
        }

        $this->branchContext->set($branch);
        $request->attributes->set('branch', $branch);

        return $next($request);
    }
}
