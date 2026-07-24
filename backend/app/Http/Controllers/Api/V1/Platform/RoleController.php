<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Identity\Models\Role;
use App\Domain\Identity\Services\RbacService;
use App\Domain\Shared\Services\AuditLogger;
use App\Domain\Shared\Support\ApiResponse;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RoleController extends Controller
{
    public function index(): JsonResponse
    {
        $rbac = app(RbacService::class);

        $platformRoles = $rbac->listPlatformRoles()->map(function (array $role) {
            $role['is_template'] = false;

            return $role;
        });

        $garageTemplates = $rbac->listGarageRoleTemplates();

        $roles = $platformRoles
            ->concat($garageTemplates)
            ->sortBy(fn (array $r) => ($r['realm'] === Role::REALM_PLATFORM ? '0' : '1').$r['name'])
            ->values()
            ->all();

        $platformGrouped = $rbac->permissionsGrouped(Role::REALM_PLATFORM);
        $tenantGrouped = $rbac->permissionsGrouped(Role::REALM_TENANT);

        return ApiResponse::success([
            'summary' => [
                'total' => count($roles),
                'platform' => $platformRoles->count(),
                'garage_templates' => $garageTemplates->count(),
            ],
            'roles' => $roles,
            'permissions' => [
                'grouped' => $platformGrouped,
                'codes' => collect($platformGrouped)
                    ->flatMap(fn ($g) => collect($g['permissions'])->pluck('code'))
                    ->values()
                    ->all(),
                'platform' => [
                    'grouped' => $platformGrouped,
                ],
                'tenant' => [
                    'grouped' => $tenantGrouped,
                ],
            ],
            'generated_at' => now()->toIso8601String(),
        ]);
    }

    public function syncPermissions(Request $request, string $uuid): JsonResponse
    {
        $data = $request->validate([
            'permissions' => ['required', 'array'],
            'permissions.*' => ['string'],
        ]);

        $rbac = app(RbacService::class);

        if (str_starts_with($uuid, 'template:')) {
            $code = substr($uuid, strlen('template:'));
            $templates = $rbac->listGarageRoleTemplates();
            $before = $templates->firstWhere('code', $code)['permissions'] ?? [];

            $result = $rbac->syncGarageTemplatePermissions($code, $data['permissions']);
            if ($result instanceof JsonResponse) {
                return $result;
            }

            $afterRole = $result['role'];

            app(AuditLogger::class)->log(
                action: 'platform.garage_role_template_permissions_updated',
                actorType: 'platform_user',
                actorId: $request->user()?->id,
                before: ['code' => $code, 'permissions' => $before],
                after: [
                    'code' => $code,
                    'permissions' => $afterRole['permissions'],
                    'updated_tenants' => $result['updated_tenants'],
                ],
                request: $request
            );

            return ApiResponse::success([
                'role' => $afterRole,
                'updated_tenants' => $result['updated_tenants'],
            ]);
        }

        $role = $rbac->findPlatformRole($uuid);
        if ($role === null) {
            return ApiResponse::error('Role not found.', 'ROLE_NOT_FOUND', 404);
        }

        $before = $role->permissions->pluck('code')->values()->all();
        $result = $rbac->syncRolePermissions($role, $data['permissions']);
        if ($result instanceof JsonResponse) {
            return $result;
        }

        $afterRole = $rbac->transformRole($result);

        app(AuditLogger::class)->log(
            action: 'platform.role_permissions_updated',
            actorType: 'platform_user',
            actorId: $request->user()?->id,
            entity: $result,
            before: ['permissions' => $before],
            after: ['permissions' => $afterRole['permissions']],
            request: $request
        );

        return ApiResponse::success([
            'role' => $afterRole,
            'updated_tenants' => 0,
        ]);
    }
}
