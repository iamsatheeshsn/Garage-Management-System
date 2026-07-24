<?php

namespace App\Domain\Tenancy\Services;

use App\Domain\Tenancy\Models\Tenant;
use App\Domain\Tenancy\Models\TenantSetting;

class TenantSettingsService
{
    public function get(Tenant $tenant, string $key, mixed $default = null): mixed
    {
        $row = TenantSetting::query()
            ->where('tenant_id', $tenant->id)
            ->where('key', $key)
            ->first();

        return $row?->value_json ?? $default;
    }

    public function set(Tenant $tenant, string $key, mixed $value): TenantSetting
    {
        return TenantSetting::query()->updateOrCreate(
            [
                'tenant_id' => $tenant->id,
                'key' => $key,
            ],
            [
                'value_json' => $value,
            ]
        );
    }

    /**
     * @return array<string, mixed>
     */
    public function all(Tenant $tenant): array
    {
        return TenantSetting::query()
            ->where('tenant_id', $tenant->id)
            ->pluck('value_json', 'key')
            ->all();
    }

    /**
     * @return array<string, mixed>
     */
    public function defaults(): array
    {
        return [
            'qc.mandatory' => true,
            'inventory.allow_negative_stock' => false,
            'appointments.auto_confirm' => false,
            'estimates.reapproval_threshold_percent' => 10,
            'tax.inclusive' => false,
        ];
    }

    public function seedDefaults(Tenant $tenant): void
    {
        foreach ($this->defaults() as $key => $value) {
            $this->set($tenant, $key, $value);
        }
    }
}
