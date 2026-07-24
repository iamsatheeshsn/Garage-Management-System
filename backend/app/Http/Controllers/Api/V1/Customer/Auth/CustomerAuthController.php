<?php

namespace App\Http\Controllers\Api\V1\Customer\Auth;

use App\Domain\Identity\Models\CustomerUser;
use App\Domain\Platform\Support\PasswordPolicy;
use App\Domain\Shared\Services\AuditLogger;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class CustomerAuthController extends Controller
{
    public function login(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
            'device_name' => ['nullable', 'string', 'max:100'],
        ]);

        $tenant = $tenantContext->require();

        $user = CustomerUser::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->where('email', $credentials['email'])
            ->first();

        if (! $user || ! Hash::check($credentials['password'], (string) $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['The provided credentials are incorrect.'],
            ]);
        }

        if ($user->status !== 'active') {
            return ApiResponse::error('Customer account is not active.', 'CUSTOMER_INACTIVE', 403);
        }

        $token = $user->createToken($credentials['device_name'] ?? 'customer-api')->plainTextToken;

        app(AuditLogger::class)->log(
            action: 'customer.login',
            tenantId: $tenant->id,
            actorType: 'customer_user',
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
        /** @var CustomerUser $user */
        $user = $request->user();

        return ApiResponse::success($this->userPayload($user));
    }

    public function logout(Request $request): JsonResponse
    {
        /** @var CustomerUser $user */
        $user = $request->user();
        $user->currentAccessToken()?->delete();

        return ApiResponse::success(['message' => 'Logged out.']);
    }

    public function changePassword(Request $request): JsonResponse
    {
        /** @var CustomerUser $user */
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
            action: 'customer.password_changed',
            tenantId: $user->tenant_id,
            actorType: 'customer_user',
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

    protected function userPayload(CustomerUser $user): array
    {
        $customer = $user->customer_id
            ? $user->customer()->withoutGlobalScopes()->first()
            : null;

        return [
            'uuid' => $user->uuid,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'role' => $user->role,
            'status' => $user->status,
            'realm' => 'customer',
            'customer' => $customer ? [
                'uuid' => $customer->uuid,
                'display_name' => $customer->display_name,
            ] : null,
        ];
    }
}
