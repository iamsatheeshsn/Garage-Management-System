<?php

namespace App\Http\Controllers\Api\V1\Staff;

use App\Domain\Identity\Models\StaffUser;
use App\Domain\Identity\Services\RbacService;
use App\Domain\Shared\Services\AuditLogger;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RoleController extends Controller
{
    public function index(TenantContext $tenantContext): JsonResponse
    {
        $rbac = app(RbacService::class);

        $roles = \App\Domain\Identity\Models\Role::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantContext->id())
            ->where('realm', \App\Domain\Identity\Models\Role::REALM_TENANT)
            ->with('permissions')
            ->orderBy('name')
            ->get()
            ->map(fn ($role) => $rbac->transformRole($role));

        return ApiResponse::success($roles);
    }

    public function show(string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $role = app(RbacService::class)->findTenantRole((int) $tenantContext->id(), $uuid);

        if ($role === null) {
            return ApiResponse::error('Role not found.', 'ROLE_NOT_FOUND', 404);
        }

        return ApiResponse::success(app(RbacService::class)->transformRole($role));
    }

    public function syncPermissions(Request $request, string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $data = $request->validate([
            'permissions' => ['required', 'array'],
            'permissions.*' => ['string'],
        ]);

        $rbac = app(RbacService::class);
        $role = $rbac->findTenantRole((int) $tenantContext->id(), $uuid);

        if ($role === null) {
            return ApiResponse::error('Role not found.', 'ROLE_NOT_FOUND', 404);
        }

        $before = $role->permissions->pluck('code')->values()->all();
        $result = $rbac->syncRolePermissions($role, $data['permissions']);

        if ($result instanceof JsonResponse) {
            return $result;
        }

        /** @var StaffUser|null $actor */
        $actor = $request->user();

        app(AuditLogger::class)->log(
            action: 'role.permissions_updated',
            tenantId: $tenantContext->id(),
            actorType: 'staff_user',
            actorId: $actor?->id,
            entity: $result,
            before: ['permissions' => $before],
            after: ['permissions' => $result->permissions->pluck('code')->values()->all()],
            request: $request
        );

        return ApiResponse::success($rbac->transformRole($result));
    }
}
