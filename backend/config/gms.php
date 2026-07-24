<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Central / Platform Hosts
    |--------------------------------------------------------------------------
    |
    | Hostnames that are NOT tenant subdomains (platform admin, apex API, etc.).
    |
    */
    'central_domains' => array_filter(array_map('trim', explode(',', env(
        'GMS_CENTRAL_DOMAINS',
        'localhost,127.0.0.1,admin.localhost'
    )))),

    /*
    |--------------------------------------------------------------------------
    | Tenant Resolution
    |--------------------------------------------------------------------------
    */
    'tenant' => [
        'resolver' => env('GMS_TENANT_RESOLVER', 'subdomain'), // subdomain|header|path
        'header' => env('GMS_TENANT_HEADER', 'X-Tenant'),
        'suspend_blocks_write' => true,
    ],

    /*
    |--------------------------------------------------------------------------
    | Branch Context
    |--------------------------------------------------------------------------
    */
    'branch' => [
        'header' => env('GMS_BRANCH_HEADER', 'X-Branch-Id'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Local Tenant File Storage
    |--------------------------------------------------------------------------
    */
    'storage' => [
        'disk' => env('GMS_STORAGE_DISK', 'local'),
        'root_prefix' => 'tenants',
        'max_upload_kb' => (int) env('GMS_MAX_UPLOAD_KB', 10240),
        'allowed_mimes' => [
            'image/jpeg',
            'image/png',
            'image/webp',
            'application/pdf',
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Mobile / Native Client Readiness
    |--------------------------------------------------------------------------
    |
    | V1 ships web portals only. These settings prepare the same /api/v1 surface
    | for future staff & customer native clients (Bearer tokens, no CSRF).
    |
    */
    'client' => [
        'headers' => [
            'name' => env('GMS_CLIENT_NAME_HEADER', 'X-Client-Name'),
            'version' => env('GMS_CLIENT_VERSION_HEADER', 'X-Client-Version'),
            'platform' => env('GMS_CLIENT_PLATFORM_HEADER', 'X-Client-Platform'),
        ],
        /*
         * Optional minimum app versions keyed by X-Client-Name.
         * Example: 'gms-staff-ios' => '1.0.0'
         * Empty = do not enforce (V1 default).
         */
        'min_versions' => array_filter([
            // env examples can be added later without code changes
        ]),
        'push_registration_enabled' => (bool) env('GMS_PUSH_REGISTRATION_ENABLED', true),
        'push_delivery_enabled' => (bool) env('GMS_PUSH_DELIVERY_ENABLED', false),
    ],

];
