<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Domain\Identity\Enums\StaffUserStatus;
use App\Domain\Identity\Models\PlatformUser;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Shared\Services\AuditLogger;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Enums\TenantStatus;
use App\Http\Controllers\Api\V1\Platform\Auth\PlatformAuthController;
use App\Http\Controllers\Api\V1\Staff\Auth\StaffAuthController;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

/**
 * Unified admin-portal login: email + password only.
 * Resolves platform vs garage staff automatically; staff get their tenant from the account.
 */
class PortalLoginController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
            'device_name' => ['nullable', 'string', 'max:100'],
        ]);

        $email = strtolower(trim($credentials['email']));
        $device = $credentials['device_name'] ?? 'admin-portal';

        $platform = PlatformUser::query()->whereRaw('LOWER(email) = ?', [$email])->first();
        if ($platform && Hash::check($credentials['password'], (string) $platform->password)) {
            if (! $platform->is_active) {
                return ApiResponse::error('Platform account is disabled.', 'PLATFORM_INACTIVE', 403);
            }

            $platform->forceFill(['last_login_at' => now()])->save();
            $token = $platform->createToken($device)->plainTextToken;

            app(AuditLogger::class)->log(
                action: 'platform.login',
                actorType: 'platform_user',
                actorId: $platform->id,
                entity: $platform,
                request: $request
            );

            return ApiResponse::success([
                'token' => $token,
                'token_type' => 'Bearer',
                'realm' => 'platform',
                'tenant' => null,
                'user' => app(PlatformAuthController::class)->userPayload($platform),
            ]);
        }

        $candidates = StaffUser::query()
            ->withoutGlobalScopes()
            ->with(['tenant', 'roles', 'branches', 'defaultBranch'])
            ->whereRaw('LOWER(email) = ?', [$email])
            ->get()
            ->filter(fn (StaffUser $user) => Hash::check($credentials['password'], (string) $user->password))
            ->values();

        if ($candidates->isEmpty()) {
            throw ValidationException::withMessages([
                'email' => ['The provided credentials are incorrect.'],
            ]);
        }

        if ($candidates->count() > 1) {
            return ApiResponse::error(
                'This email is linked to more than one garage. Contact support to resolve the account.',
                'AMBIGUOUS_ACCOUNT',
                409
            );
        }

        /** @var StaffUser $user */
        $user = $candidates->first();
        $tenant = $user->tenant;

        if (! $tenant || $tenant->trashed()) {
            return ApiResponse::error('Garage account not found.', 'TENANT_NOT_FOUND', 404);
        }

        if ($tenant->status === TenantStatus::Suspended) {
            return ApiResponse::error('This garage is suspended.', 'TENANT_SUSPENDED', 403);
        }

        if (! $tenant->status->allowsAccess()) {
            return ApiResponse::error('This garage account is not accessible.', 'TENANT_INACTIVE', 403);
        }

        if ($user->status !== StaffUserStatus::Active) {
            return ApiResponse::error('Staff account is not active.', 'STAFF_INACTIVE', 403);
        }

        $user->forceFill(['last_login_at' => now()])->save();
        $token = $user->createToken($device)->plainTextToken;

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
            'realm' => 'staff',
            'tenant' => [
                'slug' => $tenant->slug,
                'legal_name' => $tenant->legal_name,
                'status' => $tenant->status->value,
            ],
            'user' => app(StaffAuthController::class)->userPayload($user),
        ]);
    }
}
