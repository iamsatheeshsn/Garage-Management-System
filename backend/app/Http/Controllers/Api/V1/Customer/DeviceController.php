<?php

namespace App\Http\Controllers\Api\V1\Customer;

use App\Domain\Identity\Models\CustomerUser;
use App\Domain\Mobile\Services\ClientContext;
use App\Domain\Mobile\Services\DeviceRegistrationService;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DeviceController extends Controller
{
    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        /** @var CustomerUser $user */
        $user = $request->user();

        return ApiResponse::success(
            app(DeviceRegistrationService::class)->listForOwner((int) $ctx->id(), 'customer_user', (int) $user->id)
        );
    }

    public function store(Request $request, TenantContext $ctx): JsonResponse
    {
        $data = $request->validate([
            'platform' => ['required', 'string', 'max:32'],
            'push_token' => ['nullable', 'string', 'max:512'],
            'device_name' => ['nullable', 'string', 'max:120'],
            'app_version' => ['nullable', 'string', 'max:40'],
            'client_name' => ['nullable', 'string', 'max:80'],
        ]);

        /** @var CustomerUser $user */
        $user = $request->user();
        $result = app(DeviceRegistrationService::class)->register(
            (int) $ctx->id(),
            'customer_user',
            (int) $user->id,
            $data,
            app(ClientContext::class)
        );

        if ($result instanceof JsonResponse) {
            return $result;
        }

        return ApiResponse::success(
            app(DeviceRegistrationService::class)->transform($result),
            status: 201
        );
    }

    public function destroy(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        /** @var CustomerUser $user */
        $user = $request->user();
        $result = app(DeviceRegistrationService::class)->revoke(
            (int) $ctx->id(),
            'customer_user',
            (int) $user->id,
            $uuid
        );

        if ($result instanceof JsonResponse) {
            return $result;
        }

        return ApiResponse::success(['message' => 'Device revoked.']);
    }
}
