<?php

return [

    'defaults' => [
        'guard' => env('AUTH_GUARD', 'staff'),
        'passwords' => env('AUTH_PASSWORD_BROKER', 'staff'),
    ],

    'guards' => [
        // Session drivers only — Sanctum bearer tokens resolve via tokenable morph.
        // Using driver "sanctum" here causes infinite recursion with auth:sanctum.
        'staff' => [
            'driver' => 'session',
            'provider' => 'staff_users',
        ],
        'customer' => [
            'driver' => 'session',
            'provider' => 'customer_users',
        ],
        'platform' => [
            'driver' => 'session',
            'provider' => 'platform_users',
        ],
        'web' => [
            'driver' => 'session',
            'provider' => 'staff_users',
        ],
    ],

    'providers' => [
        'staff_users' => [
            'driver' => 'eloquent',
            'model' => App\Domain\Identity\Models\StaffUser::class,
        ],
        'customer_users' => [
            'driver' => 'eloquent',
            'model' => App\Domain\Identity\Models\CustomerUser::class,
        ],
        'platform_users' => [
            'driver' => 'eloquent',
            'model' => App\Domain\Identity\Models\PlatformUser::class,
        ],
    ],

    'passwords' => [
        'staff' => [
            'provider' => 'staff_users',
            'table' => env('AUTH_PASSWORD_RESET_TOKEN_TABLE', 'password_reset_tokens'),
            'expire' => 60,
            'throttle' => 60,
        ],
        'customer' => [
            'provider' => 'customer_users',
            'table' => env('AUTH_PASSWORD_RESET_TOKEN_TABLE', 'password_reset_tokens'),
            'expire' => 60,
            'throttle' => 60,
        ],
        'platform' => [
            'provider' => 'platform_users',
            'table' => env('AUTH_PASSWORD_RESET_TOKEN_TABLE', 'password_reset_tokens'),
            'expire' => 60,
            'throttle' => 60,
        ],
    ],

    'password_timeout' => env('AUTH_PASSWORD_TIMEOUT', 10800),

];
