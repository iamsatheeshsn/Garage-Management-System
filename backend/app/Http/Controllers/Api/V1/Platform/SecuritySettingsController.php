<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Identity\Models\PlatformUser;
use App\Domain\Platform\Services\PlatformSettingsService;
use App\Domain\Shared\Services\AuditLogger;
use App\Domain\Shared\Support\ApiResponse;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SecuritySettingsController extends Controller
{
    public function show(PlatformSettingsService $settings): JsonResponse
    {
        return ApiResponse::success($this->payload($settings));
    }

    public function update(Request $request, PlatformSettingsService $settings): JsonResponse
    {
        $data = $request->validate([
            'security' => ['required', 'array'],
            'security.session_timeout_minutes' => ['sometimes', 'integer', 'min:15', 'max:1440'],
            'security.idle_logout_minutes' => ['sometimes', 'integer', 'min:5', 'max:720'],
            'security.max_login_attempts' => ['sometimes', 'integer', 'min:3', 'max:20'],
            'security.lockout_minutes' => ['sometimes', 'integer', 'min:1', 'max:1440'],
            'security.password_min_length' => ['sometimes', 'integer', 'min:6', 'max:128'],
            'security.require_uppercase' => ['sometimes', 'boolean'],
            'security.require_number' => ['sometimes', 'boolean'],
            'security.require_special' => ['sometimes', 'boolean'],
            'security.require_mfa_platform' => ['sometimes', 'boolean'],
            'security.force_https' => ['sometimes', 'boolean'],
            'security.allow_remember_me' => ['sometimes', 'boolean'],
            'security.audit_retention_days' => ['sometimes', 'integer', 'min:30', 'max:2555'],
            'security.ip_allowlist_enabled' => ['sometimes', 'boolean'],
            'security.ip_allowlist' => ['sometimes', 'nullable', 'string', 'max:5000'],
        ]);

        $flat = [];
        foreach ($data['security'] ?? [] as $field => $value) {
            $flat['security.'.$field] = $value;
        }

        $before = $settings->resolvedForGroups([PlatformSettingsService::SECURITY_GROUP]);
        $settings->updateMany($flat);
        $after = $settings->resolvedForGroups([PlatformSettingsService::SECURITY_GROUP]);

        $this->audit($request, 'platform.security_settings_updated', $before, $after);

        return ApiResponse::success($this->payload($settings));
    }

    public function reset(Request $request, PlatformSettingsService $settings): JsonResponse
    {
        $before = $settings->resolvedForGroups([PlatformSettingsService::SECURITY_GROUP]);
        $settings->resetGroups([PlatformSettingsService::SECURITY_GROUP]);
        $after = $settings->resolvedForGroups([PlatformSettingsService::SECURITY_GROUP]);

        $this->audit($request, 'platform.security_settings_reset', $before, $after);

        return ApiResponse::success($this->payload($settings));
    }

    protected function payload(PlatformSettingsService $settings): array
    {
        $flat = $settings->resolvedForGroups([PlatformSettingsService::SECURITY_GROUP]);
        $defaults = $settings->securityDefaults();
        $grouped = $settings->grouped($flat);

        return [
            'settings' => $flat,
            'grouped' => $grouped['security'] ?? [],
            'defaults' => $defaults,
            'summary' => [
                'total_keys' => count($defaults),
                'customized' => $settings->customizedCount($flat, $defaults),
                'session_timeout_minutes' => (int) ($flat['security.session_timeout_minutes'] ?? 120),
                'max_login_attempts' => (int) ($flat['security.max_login_attempts'] ?? 5),
                'require_mfa_platform' => (bool) ($flat['security.require_mfa_platform'] ?? false),
                'ip_allowlist_enabled' => (bool) ($flat['security.ip_allowlist_enabled'] ?? false),
                'password_min_length' => (int) ($flat['security.password_min_length'] ?? 8),
            ],
            'related' => $settings->relatedLinks('/platform/settings/security'),
            'generated_at' => now()->toIso8601String(),
        ];
    }

    protected function audit(Request $request, string $action, array $before, array $after): void
    {
        $actor = $request->user();
        app(AuditLogger::class)->log(
            $action,
            null,
            $actor instanceof PlatformUser ? 'platform_user' : 'system',
            $actor instanceof PlatformUser ? $actor->id : null,
            null,
            $before,
            $after,
            $request
        );
    }
}
