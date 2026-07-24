<?php

namespace App\Domain\Mobile\Services;

use App\Domain\Mobile\Models\DeviceRegistration;
use App\Domain\Shared\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Str;

class DeviceRegistrationService
{
    public function listForOwner(int $tenantId, string $ownerType, int $ownerId): array
    {
        return DeviceRegistration::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('owner_type', $ownerType)
            ->where('owner_id', $ownerId)
            ->whereNull('revoked_at')
            ->orderByDesc('last_seen_at')
            ->orderByDesc('id')
            ->get()
            ->map(fn (DeviceRegistration $d) => $this->transform($d))
            ->values()
            ->all();
    }

    public function register(
        int $tenantId,
        string $ownerType,
        int $ownerId,
        array $input,
        ?ClientContext $client = null
    ): DeviceRegistration|JsonResponse {
        if (! config('gms.client.push_registration_enabled', true)) {
            return ApiResponse::error('Device registration is disabled.', 'DEVICE_REGISTRATION_DISABLED', 403);
        }

        $platform = strtolower((string) ($input['platform'] ?? ''));
        if (! in_array($platform, ['ios', 'android', 'web', 'other'], true)) {
            return ApiResponse::error('platform must be ios, android, web, or other.', 'INVALID_PLATFORM', 422);
        }

        $pushToken = isset($input['push_token']) ? trim((string) $input['push_token']) : null;
        if ($pushToken === '') {
            $pushToken = null;
        }

        $existing = null;
        if ($pushToken !== null) {
            $existing = DeviceRegistration::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('push_token', $pushToken)
                ->first();
        }

        if (! $existing) {
            $existing = DeviceRegistration::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('owner_type', $ownerType)
                ->where('owner_id', $ownerId)
                ->where('platform', $platform)
                ->where('device_name', $input['device_name'] ?? null)
                ->whereNull('revoked_at')
                ->orderByDesc('id')
                ->first();
        }

        $payload = [
            'tenant_id' => $tenantId,
            'owner_type' => $ownerType,
            'owner_id' => $ownerId,
            'platform' => $platform,
            'push_token' => $pushToken,
            'device_name' => $input['device_name'] ?? null,
            'app_version' => $input['app_version'] ?? $client?->version(),
            'client_name' => $input['client_name'] ?? $client?->name(),
            'last_seen_at' => now(),
            'revoked_at' => null,
        ];

        if ($existing) {
            $existing->fill($payload)->save();

            return $existing->fresh();
        }

        return DeviceRegistration::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            ...$payload,
        ]);
    }

    public function revoke(
        int $tenantId,
        string $ownerType,
        int $ownerId,
        string $uuid
    ): true|JsonResponse {
        $device = DeviceRegistration::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('owner_type', $ownerType)
            ->where('owner_id', $ownerId)
            ->where('uuid', $uuid)
            ->first();

        if (! $device) {
            return ApiResponse::error('Device not found.', 'NOT_FOUND', 404);
        }

        $device->forceFill([
            'revoked_at' => now(),
            'push_token' => null,
        ])->save();

        return true;
    }

    public function transform(DeviceRegistration $device): array
    {
        return [
            'uuid' => $device->uuid,
            'platform' => $device->platform,
            'device_name' => $device->device_name,
            'app_version' => $device->app_version,
            'client_name' => $device->client_name,
            'has_push_token' => filled($device->push_token),
            'push_delivery_enabled' => (bool) config('gms.client.push_delivery_enabled', false),
            'last_seen_at' => optional($device->last_seen_at)?->toIso8601String(),
            'created_at' => optional($device->created_at)?->toIso8601String(),
        ];
    }
}
