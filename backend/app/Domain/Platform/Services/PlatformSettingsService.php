<?php

namespace App\Domain\Platform\Services;

use App\Domain\Platform\Models\PlatformSetting;

class PlatformSettingsService
{
    public const GLOBAL_GROUPS = ['platform', 'defaults', 'operations', 'notifications'];

    public const SECURITY_GROUP = 'security';

    public const BACKUP_GROUP = 'backup';

    public const LOCALIZATION_GROUP = 'localization';

    /**
     * @return array<string, mixed>
     */
    public function defaults(): array
    {
        return array_merge(
            $this->globalDefaults(),
            $this->securityDefaults(),
            $this->backupDefaults(),
            $this->localizationDefaults(),
        );
    }

    /**
     * @return array<string, mixed>
     */
    public function globalDefaults(): array
    {
        return [
            'platform.product_name' => 'Garage Management System',
            'platform.legal_name' => 'GMS Platform',
            'platform.tagline' => 'Multi-tenant garage operations platform',
            'platform.support_email' => 'support@gms.local',
            'platform.support_phone' => '',
            'platform.website_url' => '',
            'defaults.timezone' => 'Asia/Kolkata',
            'defaults.currency_code' => 'INR',
            'defaults.locale' => 'en',
            'operations.maintenance_mode' => false,
            'operations.maintenance_message' => 'We are performing scheduled maintenance. Please try again shortly.',
            'operations.allow_new_tenants' => true,
            'operations.default_trial_days' => 14,
            'operations.require_email_verification' => false,
            'notifications.alert_email' => 'ops@gms.local',
            'notifications.notify_on_new_tenant' => true,
            'notifications.notify_on_payment_failed' => true,
            'notifications.notify_on_trial_expiring' => true,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function securityDefaults(): array
    {
        return [
            'security.session_timeout_minutes' => 120,
            'security.idle_logout_minutes' => 60,
            'security.max_login_attempts' => 5,
            'security.lockout_minutes' => 15,
            'security.password_min_length' => 8,
            'security.require_uppercase' => true,
            'security.require_number' => true,
            'security.require_special' => false,
            'security.require_mfa_platform' => false,
            'security.force_https' => false,
            'security.allow_remember_me' => true,
            'security.audit_retention_days' => 365,
            'security.ip_allowlist_enabled' => false,
            'security.ip_allowlist' => '',
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function backupDefaults(): array
    {
        return [
            'backup.enabled' => true,
            'backup.frequency' => 'daily',
            'backup.hour_utc' => 2,
            'backup.retention_days' => 30,
            'backup.include_database' => true,
            'backup.include_uploads' => true,
            'backup.notify_on_failure' => true,
            'backup.notify_email' => 'ops@gms.local',
            'backup.storage_disk' => 'local',
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function localizationDefaults(): array
    {
        return [
            'localization.default_locale' => 'en',
            'localization.fallback_locale' => 'en',
            'localization.available_locales' => ['en', 'hi', 'ar'],
            'localization.date_format' => 'DD/MM/YYYY',
            'localization.time_format' => '24h',
            'localization.first_day_of_week' => 'monday',
            'localization.number_decimal' => '.',
            'localization.number_thousands' => ',',
            'localization.currency_display' => 'symbol',
            'localization.timezone_display' => 'Asia/Kolkata',
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function defaultsForGroups(array $groups): array
    {
        $all = $this->defaults();
        $out = [];
        foreach ($all as $key => $value) {
            $group = explode('.', $key, 2)[0] ?? '';
            if (in_array($group, $groups, true)) {
                $out[$key] = $value;
            }
        }

        return $out;
    }

    /**
     * @return array<string, mixed>
     */
    public function resolvedForGroups(array $groups): array
    {
        return array_merge($this->defaultsForGroups($groups), array_intersect_key($this->all(), $this->defaultsForGroups($groups)));
    }

    public function get(string $key, mixed $default = null): mixed
    {
        $row = PlatformSetting::query()->where('key', $key)->first();

        return $row?->value_json ?? $default;
    }

    public function set(string $key, mixed $value): PlatformSetting
    {
        return PlatformSetting::query()->updateOrCreate(
            ['key' => $key],
            ['value_json' => $value]
        );
    }

    /**
     * @return array<string, mixed>
     */
    public function all(): array
    {
        return PlatformSetting::query()->pluck('value_json', 'key')->all();
    }

    /**
     * @return array<string, mixed>
     */
    public function resolved(): array
    {
        return array_merge($this->defaults(), $this->all());
    }

    /**
     * @param  array<string, mixed>  $values
     * @return array<string, mixed>
     */
    public function updateMany(array $values): array
    {
        $defaults = $this->defaults();
        foreach ($values as $key => $value) {
            if (! array_key_exists($key, $defaults)) {
                continue;
            }
            $this->set((string) $key, $this->castValue((string) $key, $value));
        }

        return $this->resolved();
    }

    /**
     * Reset only keys belonging to the given groups.
     *
     * @param  list<string>  $groups
     * @return array<string, mixed>
     */
    public function resetGroups(array $groups): array
    {
        $keys = array_keys($this->defaultsForGroups($groups));
        if ($keys !== []) {
            PlatformSetting::query()->whereIn('key', $keys)->delete();
            foreach ($this->defaultsForGroups($groups) as $key => $value) {
                $this->set($key, $value);
            }
        }

        return $this->resolvedForGroups($groups);
    }

    /** @deprecated Use resetGroups() — kept for callers expecting full wipe of known defaults only within global. */
    public function resetToDefaults(): array
    {
        return $this->resetGroups(self::GLOBAL_GROUPS);
    }

    protected function castValue(string $key, mixed $value): mixed
    {
        $defaults = $this->defaults();
        $sample = $defaults[$key] ?? null;

        if (is_array($sample)) {
            if (is_string($value)) {
                $parts = preg_split('/[\s,]+/', $value, -1, PREG_SPLIT_NO_EMPTY) ?: [];

                return array_values(array_unique(array_map('strval', $parts)));
            }
            if (! is_array($value)) {
                return $sample;
            }

            return array_values(array_unique(array_map('strval', $value)));
        }

        if (is_bool($sample)) {
            return filter_var($value, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE) ?? (bool) $value;
        }

        if (is_int($sample)) {
            return (int) $value;
        }

        if (is_float($sample)) {
            return (float) $value;
        }

        if ($value === null) {
            return '';
        }

        return is_string($value) ? trim($value) : $value;
    }

    /**
     * @param  array<string, mixed>  $flat
     * @return array<string, array<string, mixed>>
     */
    public function grouped(array $flat): array
    {
        $groups = [];
        foreach ($flat as $key => $value) {
            $parts = explode('.', (string) $key, 2);
            $group = $parts[0] ?? 'other';
            $field = $parts[1] ?? (string) $key;
            $groups[$group][$field] = $value;
        }

        return $groups;
    }

    /**
     * @param  array<string, mixed>  $flat
     * @param  array<string, mixed>  $defaults
     */
    public function customizedCount(array $flat, array $defaults): int
    {
        $count = 0;
        foreach ($defaults as $key => $defaultValue) {
            $current = $flat[$key] ?? null;
            if (is_array($defaultValue) || is_array($current)) {
                if (json_encode(array_values((array) $current)) !== json_encode(array_values((array) $defaultValue))) {
                    $count++;
                }
            } elseif ($current != $defaultValue) {
                $count++;
            }
        }

        return $count;
    }

    /**
     * @return list<array{label: string, to: string, live: bool}>
     */
    public function relatedLinks(?string $exclude = null): array
    {
        $links = [
            ['label' => 'Global', 'to' => '/platform/settings', 'live' => true],
            ['label' => 'Security', 'to' => '/platform/settings/security', 'live' => true],
            ['label' => 'Backup', 'to' => '/platform/settings/backup', 'live' => true],
            ['label' => 'Localization', 'to' => '/platform/settings/localization', 'live' => true],
            ['label' => 'RBAC', 'to' => '/platform/settings/rbac', 'live' => true],
        ];

        if ($exclude === null) {
            return $links;
        }

        return array_values(array_filter($links, fn (array $l) => $l['to'] !== $exclude));
    }
}
