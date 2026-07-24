<?php

namespace App\Domain\Mobile\Services;

/**
 * Describes what a future mobile client can rely on today vs later.
 */
class MobileReadinessService
{
    public function manifest(): array
    {
        return [
            'api_version' => 'v1',
            'auth' => [
                'type' => 'bearer_sanctum',
                'csrf_required' => false,
                'login_fields' => ['email', 'password', 'device_name?'],
                'headers' => [
                    'authorization' => 'Authorization: Bearer {token}',
                    'tenant' => config('gms.tenant.header', 'X-Tenant'),
                    'branch' => config('gms.branch.header', 'X-Branch-Id'),
                    'client_name' => config('gms.client.headers.name'),
                    'client_version' => config('gms.client.headers.version'),
                    'client_platform' => config('gms.client.headers.platform'),
                ],
            ],
            'realms' => ['staff', 'customer', 'platform'],
            'envelope' => [
                'success' => '{ "data": ..., "meta?": ... }',
                'error' => '{ "error": { "code", "message", "fields?" } }',
            ],
            'capabilities' => [
                'push_registration' => (bool) config('gms.client.push_registration_enabled', true),
                'push_delivery' => (bool) config('gms.client.push_delivery_enabled', false),
                'token_management' => true,
                'branch_header' => true,
                'workflow_board' => true,
                'reports_dashboard' => true,
                'customer_portal_parity' => true,
            ],
            'min_client_versions' => config('gms.client.min_versions', []),
            'recommended_surface' => [
                'staff' => [
                    'POST /staff/auth/login',
                    'GET /staff/auth/me',
                    'GET|DELETE /staff/auth/tokens',
                    'POST|GET|DELETE /staff/devices',
                    'GET /staff/workflow/board',
                    'GET /staff/appointments',
                    'GET /staff/work-orders',
                    'GET /staff/reports/dashboard',
                ],
                'customer' => [
                    'POST /customer/auth/login',
                    'GET /customer/auth/me',
                    'GET|DELETE /customer/auth/tokens',
                    'POST|GET|DELETE /customer/devices',
                    'GET /customer/vehicles',
                    'GET|POST /customer/appointments',
                    'GET /customer/work-orders',
                    'GET /customer/invoices',
                ],
            ],
            'notes' => [
                'Native apps are out of V1 scope; use the same /api/v1 contracts.',
                'Send X-Client-* headers so min-version and analytics can activate later.',
                'Push delivery is stubbed until an FCM/APNs provider is configured.',
            ],
        ];
    }

    public function tenantCapabilities(): array
    {
        return [
            'api_version' => 'v1',
            'push_registration' => (bool) config('gms.client.push_registration_enabled', true),
            'push_delivery' => (bool) config('gms.client.push_delivery_enabled', false),
            'realms' => ['staff', 'customer'],
        ];
    }
}
