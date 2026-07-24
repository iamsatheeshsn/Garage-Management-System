<?php

namespace App\Domain\Identity\Services;

use App\Domain\Identity\Models\Permission;
use App\Domain\Identity\Models\Role;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Identity\Support\PermissionCatalog;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Models\Tenant;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

class RbacService
{
    public const OWNER_ROLE_CODE = 'tenant_owner';

    public const PLATFORM_OWNER_ROLE_CODE = 'platform_owner';

    public function syncPermissionCatalog(): void
    {
        foreach (PermissionCatalog::all() as $permission) {
            Permission::query()->updateOrCreate(
                ['code' => $permission['code']],
                [
                    'name' => $permission['name'],
                    'module' => $permission['module'],
                ]
            );
        }
    }

    public function provisionPlatformRoles(): void
    {
        $permissions = Permission::query()->get()->keyBy('code');

        foreach (PermissionCatalog::platformRoleTemplates() as $code => $template) {
            $role = Role::query()->withoutGlobalScopes()->firstOrCreate(
                [
                    'tenant_key' => Role::tenantKeyFor(null),
                    'code' => $code,
                ],
                [
                    'uuid' => (string) Str::uuid(),
                    'realm' => Role::REALM_PLATFORM,
                    'tenant_id' => null,
                    'name' => $template['name'],
                    'is_system' => true,
                ]
            );

            $wasCreated = $role->wasRecentlyCreated;

            $role->forceFill([
                'realm' => Role::REALM_PLATFORM,
                'tenant_id' => null,
                'name' => $template['name'],
                'is_system' => true,
            ])->save();

            // Owner always stays full-catalog. Other platform roles keep operator edits after first create.
            if ($wasCreated || $code === self::PLATFORM_OWNER_ROLE_CODE) {
                $ids = collect($template['permissions'])
                    ->map(fn (string $perm) => $permissions->get($perm)?->id)
                    ->filter()
                    ->values()
                    ->all();

                $role->permissions()->sync($ids);
            }
        }
    }

    public function provisionTenantRoles(Tenant $tenant): void
    {
        $permissions = Permission::query()->get()->keyBy('code');
        $tenantKey = Role::tenantKeyFor((int) $tenant->id);

        foreach (PermissionCatalog::roleTemplates() as $code => $template) {
            $role = Role::query()->withoutGlobalScopes()->firstOrCreate(
                [
                    'tenant_key' => $tenantKey,
                    'code' => $code,
                ],
                [
                    'uuid' => (string) Str::uuid(),
                    'realm' => Role::REALM_TENANT,
                    'tenant_id' => $tenant->id,
                    'name' => $template['name'],
                    'is_system' => true,
                ]
            );

            if ($role->name !== $template['name'] || ! $role->is_system || $role->tenant_id !== $tenant->id) {
                $role->forceFill([
                    'realm' => Role::REALM_TENANT,
                    'tenant_id' => $tenant->id,
                    'tenant_key' => $tenantKey,
                    'name' => $template['name'],
                    'is_system' => true,
                ])->save();
            }

            $ids = collect($template['permissions'])
                ->map(fn (string $perm) => $permissions->get($perm)?->id)
                ->filter()
                ->values()
                ->all();

            $role->permissions()->sync($ids);
        }
    }

    public function permissionCodesFor(StaffUser $user): Collection
    {
        $roles = $user->roles()->withoutGlobalScopes()->with('permissions')->get();

        return $roles
            ->flatMap(fn (Role $role) => $role->permissions->pluck('code'))
            ->unique()
            ->values();
    }

    public function hasPermission(StaffUser $user, string $permission): bool
    {
        return $this->permissionCodesFor($user)->contains($permission);
    }

    public function hasAnyPermission(StaffUser $user, array $permissions): bool
    {
        $owned = $this->permissionCodesFor($user);

        foreach ($permissions as $permission) {
            if ($owned->contains($permission)) {
                return true;
            }
        }

        return false;
    }

    public function canAccessAllBranches(StaffUser $user): bool
    {
        // Tenant Owner: tenant-wide access (all branches). Others: assigned branches only.
        if ($this->isTenantOwner($user)) {
            return true;
        }

        return $this->hasPermission($user, 'branches.view_all');
    }

    public function isTenantOwner(StaffUser $user): bool
    {
        return $user->roles()->withoutGlobalScopes()
            ->where('code', self::OWNER_ROLE_CODE)
            ->exists();
    }

    public function canAccessBranch(StaffUser $user, int $branchId): bool
    {
        if ($this->canAccessAllBranches($user)) {
            return true;
        }

        return $user->branches()->withoutGlobalScopes()->where('branches.id', $branchId)->exists();
    }

    public function findTenantRole(int $tenantId, string $uuid): ?Role
    {
        return Role::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('realm', Role::REALM_TENANT)
            ->where('uuid', $uuid)
            ->with('permissions')
            ->first();
    }

    /**
     * @param  list<string>  $permissionCodes
     */
    public function syncRolePermissions(Role $role, array $permissionCodes): Role|JsonResponse
    {
        if (in_array($role->code, [self::OWNER_ROLE_CODE, self::PLATFORM_OWNER_ROLE_CODE], true)) {
            return ApiResponse::error(
                'Owner role permissions cannot be modified.',
                'OWNER_ROLE_LOCKED',
                422
            );
        }

        $catalogCodes = array_column(PermissionCatalog::all(), 'code');

        if ($role->isPlatform()) {
            $allowed = array_values(array_filter(
                $catalogCodes,
                fn (string $code) => str_starts_with($code, 'platform.')
            ));
        } else {
            $allowed = array_values(array_filter(
                $catalogCodes,
                fn (string $code) => ! str_starts_with($code, 'platform.')
            ));
        }

        $invalid = array_values(array_diff($permissionCodes, $allowed));

        if ($invalid !== []) {
            return ApiResponse::error(
                'One or more permission codes are invalid for this role realm.',
                'INVALID_PERMISSIONS',
                422,
                ['permissions' => $invalid]
            );
        }

        $ids = Permission::query()
            ->whereIn('code', array_unique($permissionCodes))
            ->pluck('id')
            ->all();

        $role->permissions()->sync($ids);

        return $role->load('permissions');
    }

    /**
     * Apply permission set to every garage copy of a system role template (e.g. advisor).
     *
     * @param  list<string>  $permissionCodes
     * @return array{code: string, updated_tenants: int, role: array}|JsonResponse
     */
    public function syncGarageTemplatePermissions(string $roleCode, array $permissionCodes): array|JsonResponse
    {
        if ($roleCode === self::OWNER_ROLE_CODE) {
            return ApiResponse::error(
                'Owner role permissions cannot be modified.',
                'OWNER_ROLE_LOCKED',
                422
            );
        }

        $templates = PermissionCatalog::roleTemplates();
        if (! isset($templates[$roleCode])) {
            return ApiResponse::error('Unknown garage role template.', 'ROLE_NOT_FOUND', 404);
        }

        $allowed = array_values(array_filter(
            array_column(PermissionCatalog::all(), 'code'),
            fn (string $code) => ! str_starts_with($code, 'platform.')
        ));
        $invalid = array_values(array_diff($permissionCodes, $allowed));
        if ($invalid !== []) {
            return ApiResponse::error(
                'One or more permission codes are invalid.',
                'INVALID_PERMISSIONS',
                422,
                ['permissions' => $invalid]
            );
        }

        $ids = Permission::query()
            ->whereIn('code', array_unique($permissionCodes))
            ->pluck('id')
            ->all();

        $roles = Role::query()
            ->withoutGlobalScopes()
            ->where('realm', Role::REALM_TENANT)
            ->where('code', $roleCode)
            ->get();

        foreach ($roles as $role) {
            $role->permissions()->sync($ids);
        }

        return [
            'code' => $roleCode,
            'updated_tenants' => $roles->count(),
            'role' => [
                'uuid' => 'template:'.$roleCode,
                'realm' => Role::REALM_TENANT,
                'code' => $roleCode,
                'name' => $templates[$roleCode]['name'],
                'is_system' => true,
                'is_locked' => false,
                'is_template' => true,
                'permissions' => array_values(array_unique($permissionCodes)),
                'permission_count' => count(array_unique($permissionCodes)),
            ],
        ];
    }

    public function findPlatformRole(string $uuid): ?Role
    {
        return Role::query()
            ->withoutGlobalScopes()
            ->where('realm', Role::REALM_PLATFORM)
            ->where('uuid', $uuid)
            ->with('permissions')
            ->first();
    }

    /**
     * @param  list<string>  $roleCodes
     */
    public function syncUserRoles(StaffUser $user, array $roleCodes, int $tenantId): StaffUser|JsonResponse
    {
        $roles = Role::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('realm', Role::REALM_TENANT)
            ->whereIn('code', array_unique($roleCodes))
            ->get();

        if ($roles->count() !== count(array_unique($roleCodes))) {
            return ApiResponse::error('One or more roles are invalid.', 'INVALID_ROLES', 422);
        }

        $hadOwner = $user->roles()->withoutGlobalScopes()
            ->where('code', self::OWNER_ROLE_CODE)
            ->exists();

        $willHaveOwner = $roles->contains(fn (Role $role) => $role->code === self::OWNER_ROLE_CODE);

        if ($hadOwner && ! $willHaveOwner) {
            $ownerCount = $this->countOwners($tenantId);
            if ($ownerCount <= 1) {
                return ApiResponse::error(
                    'Cannot remove the last Tenant Owner from this garage.',
                    'LAST_OWNER_PROTECTED',
                    422
                );
            }
        }

        $user->roles()->sync($roles->pluck('id'));

        return $user->load([
            'roles' => fn ($q) => $q->withoutGlobalScopes(),
            'branches' => fn ($q) => $q->withoutGlobalScopes(),
        ]);
    }

    public function countOwners(int $tenantId): int
    {
        return StaffUser::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->whereHas('roles', function ($query) {
                $query->withoutGlobalScopes()->where('code', self::OWNER_ROLE_CODE);
            })
            ->count();
    }

    public function transformRole(Role $role): array
    {
        return [
            'uuid' => $role->uuid,
            'realm' => $role->realm ?: Role::REALM_TENANT,
            'code' => $role->code,
            'name' => $role->name,
            'is_system' => (bool) $role->is_system,
            'is_locked' => in_array($role->code, [self::OWNER_ROLE_CODE, self::PLATFORM_OWNER_ROLE_CODE], true),
            'permissions' => $role->permissions->pluck('code')->values()->all(),
            'permission_count' => $role->permissions->count(),
        ];
    }

    public function listPlatformRoles(): Collection
    {
        return Role::query()->withoutGlobalScopes()
            ->where('realm', Role::REALM_PLATFORM)
            ->with('permissions')
            ->orderBy('name')
            ->get()
            ->map(fn (Role $role) => $this->transformRole($role))
            ->values();
    }

    /**
     * System garage role templates — permissions reflect the latest synced tenant copies when present.
     */
    public function listGarageRoleTemplates(): Collection
    {
        return collect(PermissionCatalog::roleTemplates())
            ->map(function (array $template, string $code) {
                $sample = Role::query()
                    ->withoutGlobalScopes()
                    ->where('realm', Role::REALM_TENANT)
                    ->where('code', $code)
                    ->with('permissions')
                    ->orderBy('id')
                    ->first();

                $permissions = $sample
                    ? $sample->permissions->pluck('code')->values()->all()
                    : array_values($template['permissions']);

                return [
                    'uuid' => 'template:'.$code,
                    'realm' => Role::REALM_TENANT,
                    'code' => $code,
                    'name' => $template['name'],
                    'is_system' => true,
                    'is_locked' => $code === self::OWNER_ROLE_CODE,
                    'is_template' => true,
                    'permissions' => $permissions,
                    'permission_count' => count($permissions),
                ];
            })
            ->values();
    }

    public function permissionsGrouped(?string $realm = null): array
    {
        $items = collect(PermissionCatalog::all());

        if ($realm === Role::REALM_PLATFORM) {
            $items = $items->filter(fn (array $p) => str_starts_with($p['code'], 'platform.'));
        } elseif ($realm === Role::REALM_TENANT) {
            $items = $items->filter(fn (array $p) => ! str_starts_with($p['code'], 'platform.'));
        }

        return $items
            ->groupBy('module')
            ->map(fn (Collection $group, string $module) => [
                'module' => $module,
                'permissions' => $group->map(fn (array $p) => [
                    'code' => $p['code'],
                    'name' => $p['name'],
                ])->values()->all(),
            ])
            ->values()
            ->all();
    }
}
