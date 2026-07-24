<?php

namespace App\Http\Controllers\Api\V1\Staff\Auth;

use App\Domain\Identity\Enums\StaffUserStatus;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Identity\Services\RbacService;
use App\Domain\Platform\Support\PasswordPolicy;
use App\Domain\Shared\Services\AuditLogger;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class StaffAuthController extends Controller
{
    public function login(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
            'device_name' => ['nullable', 'string', 'max:100'],
        ]);

        $tenant = $tenantContext->require();

        $user = StaffUser::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->where('email', $credentials['email'])
            ->first();

        if (! $user || ! Hash::check($credentials['password'], (string) $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['The provided credentials are incorrect.'],
            ]);
        }

        if ($user->status !== StaffUserStatus::Active) {
            return ApiResponse::error('Staff account is not active.', 'STAFF_INACTIVE', 403);
        }

        $user->forceFill(['last_login_at' => now()])->save();

        $token = $user->createToken($credentials['device_name'] ?? 'staff-api')->plainTextToken;

        app(AuditLogger::class)->log(
            action: 'staff.login',
            tenantId: $tenant->id,
            actorType: 'staff_user',
            actorId: $user->id,
            entity: $user,
            request: $request
        );

        return ApiResponse::success([
            'token' => $token,
            'token_type' => 'Bearer',
            'user' => $this->userPayload($user),
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        /** @var StaffUser $user */
        $user = $request->user();

        return ApiResponse::success($this->userPayload($user));
    }

    public function logout(Request $request): JsonResponse
    {
        /** @var StaffUser $user */
        $user = $request->user();
        $user->currentAccessToken()?->delete();

        app(AuditLogger::class)->log(
            action: 'staff.logout',
            tenantId: $user->tenant_id,
            actorType: 'staff_user',
            actorId: $user->id,
            entity: $user,
            request: $request
        );

        return ApiResponse::success(['message' => 'Logged out.']);
    }

    public function changePassword(Request $request): JsonResponse
    {
        /** @var StaffUser $user */
        $user = $request->user();

        $data = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'confirmed', 'max:100'],
            'password_confirmation' => ['required', 'string'],
            'logout_other_devices' => ['sometimes', 'boolean'],
        ]);

        if (! Hash::check($data['current_password'], (string) $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['Current password is incorrect.'],
            ]);
        }

        if (Hash::check($data['password'], (string) $user->password)) {
            throw ValidationException::withMessages([
                'password' => ['New password must be different from the current password.'],
            ]);
        }

        app(PasswordPolicy::class)->assertValid($data['password']);

        $user->password = $data['password'];
        $user->save();

        if ($request->boolean('logout_other_devices')) {
            $currentId = $user->currentAccessToken()?->id;
            $user->tokens()->when($currentId, fn ($q) => $q->where('id', '!=', $currentId))->delete();
        }

        app(AuditLogger::class)->log(
            action: 'staff.password_changed',
            tenantId: $user->tenant_id,
            actorType: 'staff_user',
            actorId: $user->id,
            entity: $user,
            request: $request
        );

        return ApiResponse::success([
            'message' => 'Password updated successfully.',
            'policy' => app(PasswordPolicy::class)->rules(),
        ]);
    }

    public function passwordPolicy(): JsonResponse
    {
        return ApiResponse::success([
            'policy' => app(PasswordPolicy::class)->rules(),
        ]);
    }

    public function userPayload(StaffUser $user): array
    {
        $rbac = app(RbacService::class);
        $permissions = $rbac->permissionCodesFor($user)->values()->all();

        $roles = $user->relationLoaded('roles')
            ? $user->roles
            : $user->roles()->withoutGlobalScopes()->get();

        $branches = $user->relationLoaded('branches')
            ? $user->branches
            : $user->branches()->withoutGlobalScopes()->get();

        $defaultBranch = $user->relationLoaded('defaultBranch')
            ? $user->defaultBranch
            : $user->defaultBranch()->withoutGlobalScopes()->first();

        $allBranches = $rbac->canAccessAllBranches($user);

        $tenant = $user->relationLoaded('tenant')
            ? $user->tenant
            : $user->tenant()->withoutGlobalScopes()->first();

        return [
            'uuid' => $user->uuid,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'status' => $user->status->value,
            'realm' => 'staff',
            'tenant' => $tenant ? [
                'slug' => $tenant->slug,
                'legal_name' => $tenant->legal_name,
                'status' => $tenant->status->value,
            ] : null,
            'is_tenant_owner' => $rbac->isTenantOwner($user),
            'can_access_all_branches' => $allBranches,
            'access_scope' => $allBranches ? 'tenant' : 'branch',
            'default_branch' => $defaultBranch ? [
                'uuid' => $defaultBranch->uuid,
                'code' => $defaultBranch->code,
                'name' => $defaultBranch->name,
            ] : null,
            'roles' => $roles->map(fn ($role) => [
                'code' => $role->code,
                'name' => $role->name,
            ])->values()->all(),
            'permissions' => $permissions,
            'branches' => $branches->map(fn ($branch) => [
                'uuid' => $branch->uuid,
                'code' => $branch->code,
                'name' => $branch->name,
                'is_primary' => (bool) ($branch->pivot->is_primary ?? false),
            ])->values()->all(),
        ];
    }
}
