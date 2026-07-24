<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Identity\Models\PlatformUser;
use App\Domain\Platform\Services\PlatformSettingsService;
use App\Domain\Shared\Services\AuditLogger;
use App\Domain\Shared\Support\ApiResponse;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class LocalizationSettingsController extends Controller
{
    public const LOCALE_CATALOG = [
        ['code' => 'en', 'label' => 'English'],
        ['code' => 'hi', 'label' => 'Hindi'],
        ['code' => 'ar', 'label' => 'Arabic'],
        ['code' => 'es', 'label' => 'Spanish'],
        ['code' => 'fr', 'label' => 'French'],
        ['code' => 'de', 'label' => 'German'],
    ];

    public function show(PlatformSettingsService $settings): JsonResponse
    {
        return ApiResponse::success($this->payload($settings));
    }

    public function update(Request $request, PlatformSettingsService $settings): JsonResponse
    {
        $allowed = array_column(self::LOCALE_CATALOG, 'code');

        $data = $request->validate([
            'localization' => ['required', 'array'],
            'localization.default_locale' => ['sometimes', 'string', Rule::in($allowed)],
            'localization.fallback_locale' => ['sometimes', 'string', Rule::in($allowed)],
            'localization.available_locales' => ['sometimes', 'array', 'min:1'],
            'localization.available_locales.*' => ['string', Rule::in($allowed)],
            'localization.date_format' => ['sometimes', Rule::in(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'])],
            'localization.time_format' => ['sometimes', Rule::in(['12h', '24h'])],
            'localization.first_day_of_week' => ['sometimes', Rule::in(['monday', 'sunday', 'saturday'])],
            'localization.number_decimal' => ['sometimes', 'string', 'size:1'],
            'localization.number_thousands' => ['sometimes', 'string', 'max:1'],
            'localization.currency_display' => ['sometimes', Rule::in(['symbol', 'code'])],
            'localization.timezone_display' => ['sometimes', 'string', 'max:64'],
        ]);

        $loc = $data['localization'];
        if (isset($loc['available_locales']) && isset($loc['default_locale'])) {
            if (! in_array($loc['default_locale'], $loc['available_locales'], true)) {
                $loc['available_locales'][] = $loc['default_locale'];
            }
        }
        if (isset($loc['available_locales']) && isset($loc['fallback_locale'])) {
            if (! in_array($loc['fallback_locale'], $loc['available_locales'], true)) {
                $loc['available_locales'][] = $loc['fallback_locale'];
            }
        }

        $flat = [];
        foreach ($loc as $field => $value) {
            $flat['localization.'.$field] = $value;
        }

        $before = $settings->resolvedForGroups([PlatformSettingsService::LOCALIZATION_GROUP]);
        $settings->updateMany($flat);
        $after = $settings->resolvedForGroups([PlatformSettingsService::LOCALIZATION_GROUP]);

        $this->audit($request, 'platform.localization_settings_updated', $before, $after);

        return ApiResponse::success($this->payload($settings));
    }

    public function reset(Request $request, PlatformSettingsService $settings): JsonResponse
    {
        $before = $settings->resolvedForGroups([PlatformSettingsService::LOCALIZATION_GROUP]);
        $settings->resetGroups([PlatformSettingsService::LOCALIZATION_GROUP]);
        $after = $settings->resolvedForGroups([PlatformSettingsService::LOCALIZATION_GROUP]);

        $this->audit($request, 'platform.localization_settings_reset', $before, $after);

        return ApiResponse::success($this->payload($settings));
    }

    protected function payload(PlatformSettingsService $settings): array
    {
        $flat = $settings->resolvedForGroups([PlatformSettingsService::LOCALIZATION_GROUP]);
        $defaults = $settings->localizationDefaults();
        $grouped = $settings->grouped($flat);
        $available = $flat['localization.available_locales'] ?? ['en'];
        if (! is_array($available)) {
            $available = ['en'];
        }

        return [
            'settings' => $flat,
            'grouped' => $grouped['localization'] ?? [],
            'defaults' => $defaults,
            'options' => [
                'locales' => self::LOCALE_CATALOG,
                'date_formats' => ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'],
                'time_formats' => [
                    ['value' => '12h', 'label' => '12-hour'],
                    ['value' => '24h', 'label' => '24-hour'],
                ],
                'week_starts' => [
                    ['value' => 'monday', 'label' => 'Monday'],
                    ['value' => 'sunday', 'label' => 'Sunday'],
                    ['value' => 'saturday', 'label' => 'Saturday'],
                ],
                'currency_displays' => [
                    ['value' => 'symbol', 'label' => 'Currency symbol'],
                    ['value' => 'code', 'label' => 'ISO currency code'],
                ],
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
            ],
            'summary' => [
                'total_keys' => count($defaults),
                'customized' => $settings->customizedCount($flat, $defaults),
                'default_locale' => (string) ($flat['localization.default_locale'] ?? 'en'),
                'available_count' => count($available),
                'date_format' => (string) ($flat['localization.date_format'] ?? 'DD/MM/YYYY'),
                'time_format' => (string) ($flat['localization.time_format'] ?? '24h'),
                'timezone_display' => (string) ($flat['localization.timezone_display'] ?? 'Asia/Kolkata'),
            ],
            'preview' => $this->preview($flat),
            'related' => $settings->relatedLinks('/platform/settings/localization'),
            'generated_at' => now()->toIso8601String(),
        ];
    }

    /**
     * @param  array<string, mixed>  $flat
     */
    protected function preview(array $flat): array
    {
        $dateFormat = (string) ($flat['localization.date_format'] ?? 'DD/MM/YYYY');
        $timeFormat = (string) ($flat['localization.time_format'] ?? '24h');
        $decimal = (string) ($flat['localization.number_decimal'] ?? '.');
        $thousands = (string) ($flat['localization.number_thousands'] ?? ',');
        $now = now();

        $date = match ($dateFormat) {
            'MM/DD/YYYY' => $now->format('m/d/Y'),
            'YYYY-MM-DD' => $now->format('Y-m-d'),
            default => $now->format('d/m/Y'),
        };
        $time = $timeFormat === '12h' ? $now->format('g:i A') : $now->format('H:i');
        $number = '1'.$thousands.'234'.$decimal.'56';

        return [
            'date' => $date,
            'time' => $time,
            'datetime' => $date.' '.$time,
            'number' => $number,
            'currency_example' => ($flat['localization.currency_display'] ?? 'symbol') === 'code'
                ? 'INR '.$number
                : '₹'.$number,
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
