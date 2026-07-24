<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Identity\Models\PlatformUser;
use App\Domain\Platform\Services\PlatformSettingsService;
use App\Domain\Shared\Services\AuditLogger;
use App\Domain\Shared\Support\ApiResponse;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class GlobalSettingsController extends Controller
{
    public function show(PlatformSettingsService $settings): JsonResponse
    {
        return ApiResponse::success($this->payload($settings));
    }

    public function update(Request $request, PlatformSettingsService $settings): JsonResponse
    {
        $data = $request->validate([
            'platform' => ['sometimes', 'array'],
            'platform.product_name' => ['sometimes', 'string', 'max:120'],
            'platform.legal_name' => ['sometimes', 'string', 'max:255'],
            'platform.tagline' => ['sometimes', 'nullable', 'string', 'max:500'],
            'platform.support_email' => ['sometimes', 'nullable', 'email', 'max:255'],
            'platform.support_phone' => ['sometimes', 'nullable', 'string', 'max:50'],
            'platform.website_url' => ['sometimes', 'nullable', 'string', 'max:255'],

            'defaults' => ['sometimes', 'array'],
            'defaults.timezone' => ['sometimes', 'string', 'max:64'],
            'defaults.currency_code' => ['sometimes', 'string', 'size:3'],
            'defaults.locale' => ['sometimes', 'string', 'max:20'],

            'operations' => ['sometimes', 'array'],
            'operations.maintenance_mode' => ['sometimes', 'boolean'],
            'operations.maintenance_message' => ['sometimes', 'nullable', 'string', 'max:500'],
            'operations.allow_new_tenants' => ['sometimes', 'boolean'],
            'operations.default_trial_days' => ['sometimes', 'integer', 'min:0', 'max:365'],
            'operations.require_email_verification' => ['sometimes', 'boolean'],

            'notifications' => ['sometimes', 'array'],
            'notifications.alert_email' => ['sometimes', 'nullable', 'email', 'max:255'],
            'notifications.notify_on_new_tenant' => ['sometimes', 'boolean'],
            'notifications.notify_on_payment_failed' => ['sometimes', 'boolean'],
            'notifications.notify_on_trial_expiring' => ['sometimes', 'boolean'],
        ]);

        $flat = [];
        foreach (['platform', 'defaults', 'operations', 'notifications'] as $group) {
            foreach ($data[$group] ?? [] as $field => $value) {
                $flat["{$group}.{$field}"] = $value;
            }
        }

        $before = $settings->resolved();
        $after = $settings->updateMany($flat);

        $actor = $request->user();
        app(AuditLogger::class)->log(
            'platform.global_settings_updated',
            null,
            $actor instanceof PlatformUser ? 'platform_user' : 'system',
            $actor instanceof PlatformUser ? $actor->id : null,
            null,
            $before,
            $after,
            $request
        );

        return ApiResponse::success($this->payload($settings));
    }

    public function reset(Request $request, PlatformSettingsService $settings): JsonResponse
    {
        $before = $settings->resolvedForGroups(PlatformSettingsService::GLOBAL_GROUPS);
        $after = $settings->resetGroups(PlatformSettingsService::GLOBAL_GROUPS);

        $actor = $request->user();
        app(AuditLogger::class)->log(
            'platform.global_settings_reset',
            null,
            $actor instanceof PlatformUser ? 'platform_user' : 'system',
            $actor instanceof PlatformUser ? $actor->id : null,
            null,
            $before,
            $after,
            $request
        );

        return ApiResponse::success($this->payload($settings));
    }

    protected function payload(PlatformSettingsService $settings): array
    {
        $flat = $settings->resolvedForGroups(PlatformSettingsService::GLOBAL_GROUPS);
        $grouped = $settings->grouped($flat);
        $defaults = $settings->globalDefaults();

        return [
            'settings' => $flat,
            'grouped' => $grouped,
            'defaults' => $defaults,
            'options' => [
                'timezones' => [
                    'UTC',
                    'Asia/Kolkata',
                    'Asia/Dubai',
                    'Asia/Singapore',
                    'Europe/London',
                    'Europe/Berlin',
                    'America/New_York',
                    'America/Los_Angeles',
                    'Australia/Sydney',
                ],
                'currencies' => ['INR', 'USD', 'AED', 'EUR', 'GBP', 'SGD', 'AUD'],
                'locales' => [
                    ['code' => 'en', 'label' => 'English'],
                    ['code' => 'hi', 'label' => 'Hindi'],
                    ['code' => 'ar', 'label' => 'Arabic'],
                ],
            ],
            'summary' => [
                'total_keys' => count($defaults),
                'customized' => $settings->customizedCount($flat, $defaults),
                'maintenance_mode' => (bool) ($flat['operations.maintenance_mode'] ?? false),
                'allow_new_tenants' => (bool) ($flat['operations.allow_new_tenants'] ?? true),
                'default_trial_days' => (int) ($flat['operations.default_trial_days'] ?? 14),
                'product_name' => (string) ($flat['platform.product_name'] ?? 'GMS'),
            ],
            'related' => $settings->relatedLinks('/platform/settings'),
            'generated_at' => now()->toIso8601String(),
        ];
    }
}
