<?php

namespace App\Domain\Tenancy\Services;

use App\Domain\Tenancy\Models\FeatureFlag;
use App\Domain\Tenancy\Models\Tenant;

class FeatureFlagService
{
    public function enabled(Tenant $tenant, string $featureKey, bool $default = false): bool
    {
        $override = FeatureFlag::query()
            ->where('tenant_id', $tenant->id)
            ->where('feature_key', $featureKey)
            ->first();

        if ($override) {
            return $override->is_enabled;
        }

        $tenant->loadMissing('plan.entitlements');

        $entitlement = $tenant->plan?->entitlements
            ->firstWhere('feature_key', $featureKey);

        if ($entitlement) {
            return (bool) $entitlement->is_enabled;
        }

        return $default;
    }
}
