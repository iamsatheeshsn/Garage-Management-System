<?php

namespace App\Http\Middleware;

use App\Domain\Identity\Models\CustomerUser;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Ensures the authenticated staff/customer user belongs to the resolved tenant.
 */
class EnsureUserBelongsToTenant
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        $tenantId = app(TenantContext::class)->id();

        if ($tenantId === null) {
            return ApiResponse::error('Tenant context is required.', 'TENANT_REQUIRED', 400);
        }

        if ($user instanceof StaffUser || $user instanceof CustomerUser) {
            if ((int) $user->tenant_id !== (int) $tenantId) {
                return ApiResponse::error(
                    'Token does not belong to this tenant.',
                    'TENANT_MISMATCH',
                    403
                );
            }
        }

        return $next($request);
    }
}
