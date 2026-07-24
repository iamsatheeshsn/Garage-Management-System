<?php

namespace App\Http\Controllers\Api\V1\Platform\Auth;

use App\Domain\Identity\Models\PlatformUser;
use App\Domain\Platform\Support\PasswordPolicy;
use App\Domain\Shared\Services\AuditLogger;
use App\Domain\Shared\Support\ApiResponse;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class PlatformAuthController extends Controller
{
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
            'device_name' => ['nullable', 'string', 'max:100'],
        ]);

        $user = PlatformUser::query()->where('email', $credentials['email'])->first();

        if (! $user || ! Hash::check($credentials['password'], (string) $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['The provided credentials are incorrect.'],
            ]);
        }

        if (! $user->is_active) {
            return ApiResponse::error('Platform account is disabled.', 'PLATFORM_INACTIVE', 403);
        }

        $user->forceFill(['last_login_at' => now()])->save();
        $token = $user->createToken($credentials['device_name'] ?? 'platform-api')->plainTextToken;

        app(AuditLogger::class)->log(
            action: 'platform.login',
            actorType: 'platform_user',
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
        /** @var PlatformUser $user */
        $user = $request->user();

        return ApiResponse::success($this->userPayload($user));
    }

    public function logout(Request $request): JsonResponse
    {
        /** @var PlatformUser $user */
        $user = $request->user();
        $user->currentAccessToken()?->delete();

        return ApiResponse::success(['message' => 'Logged out.']);
    }

    public function changePassword(Request $request): JsonResponse
    {
        /** @var PlatformUser $user */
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
            action: 'platform.password_changed',
            actorType: 'platform_user',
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

    public function userPayload(PlatformUser $user): array
    {
        $rbac = app(\App\Domain\Identity\Services\RbacService::class);
        $role = \App\Domain\Identity\Models\Role::query()->withoutGlobalScopes()
            ->where('realm', \App\Domain\Identity\Models\Role::REALM_PLATFORM)
            ->where('code', $user->role)
            ->with('permissions')
            ->first();

        return [
            'uuid' => $user->uuid,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role,
            'role_name' => $role?->name ?? $user->role,
            'permissions' => $role?->permissions->pluck('code')->values()->all() ?? [],
            'realm' => 'platform',
        ];
    }
}
