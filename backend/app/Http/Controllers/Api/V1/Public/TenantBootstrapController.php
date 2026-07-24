<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

class TenantBootstrapController extends Controller
{
    public function __invoke(TenantContext $tenantContext): JsonResponse
    {
        $tenant = $tenantContext->require();

        return ApiResponse::success([
            'uuid' => $tenant->uuid,
            'slug' => $tenant->slug,
            'legal_name' => $tenant->legal_name,
            'trade_name' => $tenant->trade_name,
            'status' => $tenant->status->value,
            'timezone' => $tenant->timezone,
            'currency_code' => $tenant->currency_code,
            'locale' => $tenant->locale,
            'capabilities' => app(\App\Domain\Mobile\Services\MobileReadinessService::class)->tenantCapabilities(),
        ]);
    }
}
