<?php

namespace App\Http\Middleware;

use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureTenantIsActive
{
    public function __construct(
        protected TenantContext $context
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        $tenant = $this->context->get();

        if ($tenant === null) {
            return ApiResponse::error('Tenant context missing.', 'TENANT_CONTEXT_MISSING', 500);
        }

        if (! $tenant->isAccessible()) {
            return ApiResponse::error(
                'This tenant account is not accessible.',
                'TENANT_INACTIVE',
                403
            );
        }

        if (
            config('gms.tenant.suspend_blocks_write')
            && ! $tenant->status->allowsWrites()
            && ! $request->isMethodSafe()
        ) {
            return ApiResponse::error(
                'This tenant is read-only in its current status.',
                'TENANT_READ_ONLY',
                403
            );
        }

        return $next($request);
    }
}
