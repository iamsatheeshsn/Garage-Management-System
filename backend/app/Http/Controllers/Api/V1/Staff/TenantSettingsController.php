<?php

namespace App\Http\Controllers\Api\V1\Staff;

use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\FeatureFlagService;
use App\Domain\Tenancy\Services\PlanLimitService;
use App\Domain\Tenancy\Services\TenantContext;
use App\Domain\Tenancy\Services\TenantSettingsService;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TenantSettingsController extends Controller
{
    public function show(TenantContext $tenantContext): JsonResponse
    {
        $tenant = $tenantContext->require()->load('plan');
        $settings = app(TenantSettingsService::class);
        $flags = app(FeatureFlagService::class);

        return ApiResponse::success([
            'profile' => [
                'uuid' => $tenant->uuid,
                'slug' => $tenant->slug,
                'legal_name' => $tenant->legal_name,
                'trade_name' => $tenant->trade_name,
                'timezone' => $tenant->timezone,
                'currency_code' => $tenant->currency_code,
                'locale' => $tenant->locale,
                'tax_id' => $tenant->tax_id,
                'status' => $tenant->status->value,
            ],
            'plan' => [
                'code' => $tenant->plan->code,
                'name' => $tenant->plan->name,
            ],
            'usage' => app(PlanLimitService::class)->usage($tenant),
            'settings' => array_merge($settings->defaults(), $settings->all($tenant)),
            'features' => [
                'inventory.transfers' => $flags->enabled($tenant, 'inventory.transfers', false),
                'billing.cashier_sessions' => $flags->enabled($tenant, 'billing.cashier_sessions', false),
                'notifications.sms' => $flags->enabled($tenant, 'notifications.sms', false),
            ],
        ]);
    }

    public function update(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenant = $tenantContext->require();
        $settings = app(TenantSettingsService::class);

        $data = $request->validate([
            'legal_name' => ['sometimes', 'string', 'max:255'],
            'trade_name' => ['nullable', 'string', 'max:255'],
            'timezone' => ['sometimes', 'string', 'max:64'],
            'currency_code' => ['sometimes', 'string', 'size:3'],
            'locale' => ['sometimes', 'string', 'max:20'],
            'tax_id' => ['nullable', 'string', 'max:100'],
            'settings' => ['sometimes', 'array'],
        ]);

        $tenant->fill(collect($data)->except('settings')->all())->save();

        foreach ($data['settings'] ?? [] as $key => $value) {
            if (! array_key_exists($key, $settings->defaults())) {
                continue;
            }
            $settings->set($tenant, $key, $value);
        }

        return $this->show($tenantContext);
    }
}
