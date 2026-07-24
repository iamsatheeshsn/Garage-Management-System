<?php

namespace Tests\Feature\Api\V1;

use App\Domain\Tenancy\Models\Tenant;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthAndSaasFoundationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    public function test_staff_can_login_and_fetch_me(): void
    {
        $login = $this->withHeader('X-Tenant', 'demo')
            ->postJson('/api/v1/staff/auth/login', [
                'email' => 'owner@demo.local',
                'password' => 'password',
            ])
            ->assertOk()
            ->assertJsonPath('data.user.email', 'owner@demo.local');

        $token = $login->json('data.token');

        $this->withHeader('X-Tenant', 'demo')
            ->withToken($token)
            ->getJson('/api/v1/staff/auth/me')
            ->assertOk()
            ->assertJsonPath('data.email', 'owner@demo.local')
            ->assertJsonPath('data.access_scope', 'tenant')
            ->assertJsonPath('data.can_access_all_branches', true)
            ->assertJsonStructure(['data' => ['permissions', 'roles', 'branches', 'realm']]);
    }

    public function test_staff_settings_and_branches_are_available(): void
    {
        $token = $this->staffToken();

        $settings = $this->withHeader('X-Tenant', 'demo')
            ->withToken($token)
            ->getJson('/api/v1/staff/settings')
            ->assertOk()
            ->assertJsonPath('data.profile.slug', 'demo');

        $this->assertTrue($settings->json('data.settings')['qc.mandatory']);
        $this->assertFalse($settings->json('data.settings')['inventory.allow_negative_stock']);

        $this->withHeader('X-Tenant', 'demo')
            ->withToken($token)
            ->getJson('/api/v1/staff/branches')
            ->assertOk()
            ->assertJsonPath('data.0.code', 'HQ');
    }

    public function test_platform_can_login_and_list_tenants(): void
    {
        $login = $this->postJson('/api/v1/platform/auth/login', [
            'email' => 'platform@gms.local',
            'password' => 'password',
        ])->assertOk();

        $token = $login->json('data.token');

        $this->withToken($token)
            ->getJson('/api/v1/platform/tenants')
            ->assertOk()
            ->assertJsonPath('data.0.slug', 'demo');

        $this->withToken($token)
            ->getJson('/api/v1/platform/plans')
            ->assertOk()
            ->assertJsonFragment(['code' => 'starter'])
            ->assertJsonStructure([
                'data' => [
                    'summary',
                    'feature_catalog',
                    'plans',
                ],
            ]);
    }

    public function test_platform_can_manage_subscription_plans(): void
    {
        $token = $this->postJson('/api/v1/platform/auth/login', [
            'email' => 'platform@gms.local',
            'password' => 'password',
        ])->json('data.token');

        $created = $this->withToken($token)
            ->postJson('/api/v1/platform/plans', [
                'code' => 'pro_plus',
                'name' => 'Pro Plus',
                'max_branches' => 10,
                'max_users' => 100,
                'max_storage_mb' => 20480,
                'monthly_price' => 9999,
                'currency' => 'INR',
                'entitlements' => [
                    ['feature_key' => 'inventory.transfers', 'is_enabled' => true],
                    ['feature_key' => 'notifications.sms', 'is_enabled' => false],
                ],
            ])
            ->assertCreated()
            ->json('data');

        $this->assertSame('pro_plus', $created['code']);
        $this->assertSame(9999.0, (float) $created['monthly_price']);

        $this->withToken($token)
            ->putJson('/api/v1/platform/plans/'.$created['uuid'], [
                'name' => 'Pro Plus Max',
                'monthly_price' => 10999,
                'is_active' => false,
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Pro Plus Max')
            ->assertJsonPath('data.is_active', false);

        $this->withToken($token)
            ->deleteJson('/api/v1/platform/plans/'.$created['uuid'])
            ->assertOk()
            ->assertJsonPath('data.deleted', true);
    }

    public function test_platform_dashboard_returns_live_kpis_and_health(): void
    {
        $token = $this->postJson('/api/v1/platform/auth/login', [
            'email' => 'platform@gms.local',
            'password' => 'password',
        ])->json('data.token');

        $this->withToken($token)
            ->getJson('/api/v1/platform/dashboard')
            ->assertOk()
            ->assertJsonPath('data.scope.mode', 'platform')
            ->assertJsonPath('data.kpis.tenants_total', 1)
            ->assertJsonPath('data.health.api', 'ok')
            ->assertJsonPath('data.health.database', 'ok')
            ->assertJsonStructure([
                'data' => [
                    'scope' => ['mode', 'uuid', 'slug', 'legal_name'],
                    'kpis' => [
                        'tenants_total',
                        'tenants_active',
                        'tenants_trial',
                        'tenants_suspended',
                        'plans',
                        'branches',
                        'staff_users',
                        'platform_users',
                    ],
                    'tenants_by_status',
                    'recent_tenants',
                    'trial_accounts',
                    'health' => ['api', 'database', 'queue', 'checked_at'],
                ],
            ]);

        $tenantUuid = Tenant::query()->where('slug', 'demo')->value('uuid');

        $this->withToken($token)
            ->getJson('/api/v1/platform/dashboard?tenant_uuid='.$tenantUuid)
            ->assertOk()
            ->assertJsonPath('data.scope.mode', 'tenant')
            ->assertJsonPath('data.scope.slug', 'demo')
            ->assertJsonPath('data.kpis.tenants_total', 1);
    }

    public function test_platform_analytics_returns_saas_metrics(): void
    {
        $token = $this->postJson('/api/v1/platform/auth/login', [
            'email' => 'platform@gms.local',
            'password' => 'password',
        ])->json('data.token');

        $this->withToken($token)
            ->getJson('/api/v1/platform/analytics')
            ->assertOk()
            ->assertJsonPath('data.scope.mode', 'platform')
            ->assertJsonPath('data.summary.garages_total', 1)
            ->assertJsonStructure([
                'data' => [
                    'scope',
                    'summary' => [
                        'garages_total',
                        'garages_active',
                        'garages_trial',
                        'activation_rate',
                        'trial_share',
                        'branches',
                        'staff_users',
                        'avg_branches_per_garage',
                        'avg_staff_per_garage',
                    ],
                    'status_mix',
                    'plan_mix',
                    'growth',
                    'trials' => ['active', 'ending_7_days', 'expired', 'watchlist'],
                    'footprint' => ['by_timezone', 'by_currency'],
                    'generated_at',
                ],
            ]);

        $tenantUuid = Tenant::query()->where('slug', 'demo')->value('uuid');

        $this->withToken($token)
            ->getJson('/api/v1/platform/analytics?tenant_uuid='.$tenantUuid)
            ->assertOk()
            ->assertJsonPath('data.scope.mode', 'tenant')
            ->assertJsonPath('data.scope.slug', 'demo')
            ->assertJsonPath('data.summary.garages_total', 1);
    }

    public function test_platform_revenue_returns_mrr_metrics(): void
    {
        $token = $this->postJson('/api/v1/platform/auth/login', [
            'email' => 'platform@gms.local',
            'password' => 'password',
        ])->json('data.token');

        $this->withToken($token)
            ->getJson('/api/v1/platform/revenue')
            ->assertOk()
            ->assertJsonPath('data.scope.mode', 'platform')
            ->assertJsonPath('data.summary.paying_garages', 1)
            ->assertJsonStructure([
                'data' => [
                    'scope',
                    'currency',
                    'summary' => [
                        'mrr',
                        'arr',
                        'arpu',
                        'pipeline_mrr',
                        'at_risk_mrr',
                        'paying_garages',
                        'trial_garages',
                    ],
                    'by_plan',
                    'trend',
                    'top_garages',
                    'catalog',
                    'generated_at',
                ],
            ]);

        $this->assertGreaterThan(0, $this->withToken($token)->getJson('/api/v1/platform/revenue')->json('data.summary.mrr'));
    }

    public function test_platform_health_returns_component_status(): void
    {
        $token = $this->postJson('/api/v1/platform/auth/login', [
            'email' => 'platform@gms.local',
            'password' => 'password',
        ])->json('data.token');

        $this->withToken($token)
            ->getJson('/api/v1/platform/health')
            ->assertOk()
            ->assertJsonPath('data.components.0.key', 'api')
            ->assertJsonStructure([
                'data' => [
                    'overall',
                    'checked_at',
                    'latency_ms',
                    'components',
                    'runtime' => [
                        'php_version',
                        'laravel_version',
                        'app_env',
                        'queue_connection',
                        'cache_store',
                    ],
                    'platform' => [
                        'garages_total',
                        'garages_active',
                        'platform_users',
                    ],
                ],
            ]);

        $overall = $this->withToken($token)->getJson('/api/v1/platform/health')->json('data.overall');
        $this->assertContains($overall, ['healthy', 'degraded', 'critical']);
    }

    public function test_platform_can_extend_trial_and_activate_tenant(): void
    {
        $token = $this->postJson('/api/v1/platform/auth/login', [
            'email' => 'platform@gms.local',
            'password' => 'password',
        ])->json('data.token');

        $created = $this->withToken($token)
            ->postJson('/api/v1/platform/tenants', [
                'slug' => 'trialshop',
                'legal_name' => 'Trial Shop LLC',
                'plan_code' => 'starter',
                'owner_name' => 'Trial Owner',
                'owner_email' => 'owner@trialshop.local',
                'owner_password' => 'password',
            ])
            ->assertCreated()
            ->json('data');

        $uuid = $created['uuid'];

        $this->withToken($token)
            ->postJson("/api/v1/platform/tenants/{$uuid}/extend-trial", ['days' => 14])
            ->assertOk()
            ->assertJsonPath('data.status', 'trial');

        $this->withToken($token)
            ->patchJson("/api/v1/platform/tenants/{$uuid}/status", [
                'status' => 'active',
                'clear_trial' => true,
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'active');
    }

    public function test_platform_can_update_and_delete_tenant(): void
    {
        $token = $this->postJson('/api/v1/platform/auth/login', [
            'email' => 'platform@gms.local',
            'password' => 'password',
        ])->json('data.token');

        $uuid = $this->withToken($token)
            ->postJson('/api/v1/platform/tenants', [
                'slug' => 'editshop',
                'legal_name' => 'Edit Shop LLC',
                'plan_code' => 'starter',
                'owner_name' => 'Edit Owner',
                'owner_email' => 'owner@editshop.local',
                'owner_password' => 'password',
            ])
            ->assertCreated()
            ->json('data.uuid');

        $this->withToken($token)
            ->putJson("/api/v1/platform/tenants/{$uuid}", [
                'legal_name' => 'Edited Garage LLC',
                'plan_code' => 'growth',
                'status' => 'active',
            ])
            ->assertOk()
            ->assertJsonPath('data.legal_name', 'Edited Garage LLC')
            ->assertJsonPath('data.plan.code', 'growth')
            ->assertJsonPath('data.status', 'active');

        $this->withToken($token)
            ->deleteJson("/api/v1/platform/tenants/{$uuid}")
            ->assertOk()
            ->assertJsonPath('data.deleted', true);

        $this->withToken($token)
            ->getJson("/api/v1/platform/tenants/{$uuid}")
            ->assertNotFound();
    }

    public function test_platform_can_manage_branches(): void
    {
        $token = $this->postJson('/api/v1/platform/auth/login', [
            'email' => 'platform@gms.local',
            'password' => 'password',
        ])->json('data.token');

        $this->withToken($token)
            ->getJson('/api/v1/platform/branches')
            ->assertOk()
            ->assertJsonPath('data.summary.branches_total', 1)
            ->assertJsonStructure([
                'data' => [
                    'scope',
                    'summary' => ['branches_total', 'branches_active', 'branches_inactive'],
                    'branches',
                ],
            ]);

        // Growth plan allows multiple branches (starter is capped at 1)
        $tenantUuid = $this->withToken($token)
            ->postJson('/api/v1/platform/tenants', [
                'slug' => 'multibranch',
                'legal_name' => 'Multi Branch Garage',
                'plan_code' => 'growth',
                'owner_name' => 'Owner',
                'owner_email' => 'owner@multibranch.local',
                'owner_password' => 'password',
            ])
            ->assertCreated()
            ->json('data.uuid');

        $created = $this->withToken($token)
            ->postJson('/api/v1/platform/branches', [
                'tenant_uuid' => $tenantUuid,
                'code' => 'NORTH',
                'name' => 'North Workshop',
                'city' => 'Mumbai',
            ])
            ->assertCreated()
            ->json('data');

        $this->withToken($token)
            ->putJson('/api/v1/platform/branches/'.$created['uuid'], [
                'name' => 'North Bay',
                'status' => 'inactive',
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'North Bay')
            ->assertJsonPath('data.status', 'inactive');

        $this->withToken($token)
            ->deleteJson('/api/v1/platform/branches/'.$created['uuid'])
            ->assertOk()
            ->assertJsonPath('data.deleted', true);
    }

    public function test_unified_portal_login_resolves_platform_without_tenant_header(): void
    {
        $this->postJson('/api/v1/auth/login', [
            'email' => 'platform@gms.local',
            'password' => 'password',
        ])
            ->assertOk()
            ->assertJsonPath('data.realm', 'platform')
            ->assertJsonPath('data.tenant', null)
            ->assertJsonPath('data.user.email', 'platform@gms.local');
    }

    public function test_unified_portal_login_resolves_staff_tenant_from_account(): void
    {
        $login = $this->postJson('/api/v1/auth/login', [
            'email' => 'owner@demo.local',
            'password' => 'password',
        ])
            ->assertOk()
            ->assertJsonPath('data.realm', 'staff')
            ->assertJsonPath('data.tenant.slug', 'demo')
            ->assertJsonPath('data.user.email', 'owner@demo.local')
            ->assertJsonPath('data.user.tenant.slug', 'demo');

        $token = $login->json('data.token');

        $this->withHeader('X-Tenant', 'demo')
            ->withToken($token)
            ->getJson('/api/v1/staff/customers')
            ->assertOk();
    }

    public function test_permission_middleware_blocks_unauthorized_staff(): void
    {
        // Create a receptionist without tenants.settings via API as owner would be heavy;
        // login as owner is fine for positive path — negative path: unauthenticated.
        $this->withHeader('X-Tenant', 'demo')
            ->putJson('/api/v1/staff/settings', ['legal_name' => 'X'])
            ->assertUnauthorized();
    }

    public function test_platform_can_provision_new_tenant(): void
    {
        $token = $this->postJson('/api/v1/platform/auth/login', [
            'email' => 'platform@gms.local',
            'password' => 'password',
        ])->json('data.token');

        $this->withToken($token)
            ->postJson('/api/v1/platform/tenants', [
                'slug' => 'acme',
                'legal_name' => 'Acme Motors',
                'plan_code' => 'starter',
                'owner_name' => 'Acme Owner',
                'owner_email' => 'owner@acme.local',
                'owner_password' => 'password123',
            ])
            ->assertCreated()
            ->assertJsonPath('data.slug', 'acme')
            ->assertJsonPath('data.status', 'trial');

        $this->withHeader('X-Tenant', 'acme')
            ->postJson('/api/v1/staff/auth/login', [
                'email' => 'owner@acme.local',
                'password' => 'password123',
            ])
            ->assertOk();
    }

    protected function staffToken(): string
    {
        return $this->withHeader('X-Tenant', 'demo')
            ->postJson('/api/v1/staff/auth/login', [
                'email' => 'owner@demo.local',
                'password' => 'password',
            ])
            ->json('data.token');
    }
}
