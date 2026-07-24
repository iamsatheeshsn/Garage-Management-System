<?php

namespace Tests\Feature\Api\V1;

use App\Domain\Organization\Models\Branch;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MobileApiReadinessTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    public function test_public_mobile_readiness_manifest(): void
    {
        $this->getJson('/api/v1/public/mobile-readiness')
            ->assertOk()
            ->assertJsonPath('data.api_version', 'v1')
            ->assertJsonPath('data.auth.type', 'bearer_sanctum')
            ->assertJsonPath('data.auth.csrf_required', false)
            ->assertJsonPath('data.capabilities.token_management', true)
            ->assertJsonStructure([
                'data' => [
                    'recommended_surface' => ['staff', 'customer'],
                    'capabilities',
                ],
            ]);
    }

    public function test_tenant_bootstrap_includes_capabilities(): void
    {
        $this->withHeader('X-Tenant', 'demo')
            ->getJson('/api/v1/public/tenant')
            ->assertOk()
            ->assertJsonPath('data.capabilities.api_version', 'v1')
            ->assertJsonPath('data.capabilities.push_registration', true);
    }

    public function test_bearer_staff_flow_tokens_and_devices_without_csrf(): void
    {
        $branch = Branch::query()->where('code', 'HQ')->firstOrFail();

        $login = $this->withHeaders([
            'X-Tenant' => 'demo',
            'X-Client-Name' => 'gms-staff-ios',
            'X-Client-Version' => '0.1.0',
            'X-Client-Platform' => 'ios',
        ])->postJson('/api/v1/staff/auth/login', [
            'email' => 'owner@demo.local',
            'password' => 'password',
            'device_name' => 'iphone-owner',
        ])->assertOk();

        $token = $login->json('data.token');
        $this->assertNotEmpty($token);

        $headers = [
            'X-Tenant' => 'demo',
            'X-Branch-Id' => $branch->uuid,
            'Authorization' => "Bearer {$token}",
            'X-Client-Name' => 'gms-staff-ios',
            'X-Client-Version' => '0.1.0',
            'X-Client-Platform' => 'ios',
        ];

        $this->withHeaders($headers)
            ->getJson('/api/v1/staff/auth/me')
            ->assertOk()
            ->assertJsonPath('data.realm', 'staff');

        $tokens = $this->withHeaders($headers)
            ->getJson('/api/v1/staff/auth/tokens')
            ->assertOk()
            ->json('data');

        $this->assertNotEmpty($tokens);
        $this->assertTrue(collect($tokens)->contains(fn ($t) => ($t['name'] ?? null) === 'iphone-owner'));

        $device = $this->withHeaders($headers)
            ->postJson('/api/v1/staff/devices', [
                'platform' => 'ios',
                'push_token' => 'fcm-demo-token-1',
                'device_name' => 'iPhone 16',
                'app_version' => '0.1.0',
            ])
            ->assertCreated()
            ->json('data');

        $this->assertTrue($device['has_push_token']);
        $this->assertFalse($device['push_delivery_enabled']);

        $this->withHeaders($headers)
            ->getJson('/api/v1/staff/devices')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->withHeaders($headers)
            ->deleteJson('/api/v1/staff/devices/'.$device['uuid'])
            ->assertOk();

        $this->withHeaders($headers)
            ->getJson('/api/v1/staff/devices')
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }

    public function test_customer_device_registration(): void
    {
        $login = $this->withHeaders([
            'X-Tenant' => 'demo',
            'X-Client-Platform' => 'android',
        ])->postJson('/api/v1/customer/auth/login', [
            'email' => 'customer@demo.local',
            'password' => 'password',
            'device_name' => 'pixel-customer',
        ])->assertOk();

        $token = $login->json('data.token');

        $this->withHeaders([
            'X-Tenant' => 'demo',
            'Authorization' => "Bearer {$token}",
            'X-Client-Platform' => 'android',
        ])->postJson('/api/v1/customer/devices', [
            'platform' => 'android',
            'push_token' => 'fcm-customer-1',
            'device_name' => 'Pixel',
        ])->assertCreated()
            ->assertJsonPath('data.platform', 'android');
    }

    public function test_min_client_version_can_block_outdated_apps(): void
    {
        config(['gms.client.min_versions' => ['gms-staff-ios' => '2.0.0']]);

        $this->withHeaders([
            'X-Tenant' => 'demo',
            'X-Client-Name' => 'gms-staff-ios',
            'X-Client-Version' => '1.0.0',
        ])->postJson('/api/v1/staff/auth/login', [
            'email' => 'owner@demo.local',
            'password' => 'password',
        ])->assertStatus(426)
            ->assertJsonPath('error.code', 'CLIENT_UPDATE_REQUIRED');
    }
}
