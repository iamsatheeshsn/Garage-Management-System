<?php

namespace Tests\Feature\Api\V1;

use App\Domain\Identity\Models\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PlatformRolesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    public function test_platform_roles_exist_in_roles_table(): void
    {
        $codes = Role::query()->withoutGlobalScopes()
            ->where('realm', Role::REALM_PLATFORM)
            ->pluck('code')
            ->all();

        $this->assertEqualsCanonicalizing(['platform_owner', 'platform_user'], $codes);
    }

    public function test_platform_can_list_roles(): void
    {
        $token = $this->postJson('/api/v1/platform/auth/login', [
            'email' => 'platform@gms.local',
            'password' => 'password',
        ])->assertOk()->json('data.token');

        $payload = $this->withToken($token)
            ->getJson('/api/v1/platform/roles')
            ->assertOk()
            ->assertJsonStructure([
                'data' => [
                    'summary' => ['total', 'platform', 'garage_templates'],
                    'roles' => [['uuid', 'code', 'name', 'realm', 'permissions']],
                    'permissions' => ['grouped', 'codes'],
                ],
            ])
            ->json('data');

        $codes = collect($payload['roles'])->pluck('code')->all();
        $this->assertContains('platform_owner', $codes);
        $this->assertContains('platform_user', $codes);
        $this->assertContains('tenant_owner', $codes);
        $this->assertGreaterThanOrEqual(2, $payload['summary']['platform']);
        $this->assertGreaterThanOrEqual(10, $payload['summary']['garage_templates']);

        $me = $this->withToken($token)
            ->getJson('/api/v1/platform/auth/me')
            ->assertOk()
            ->json('data');

        $this->assertSame('platform_owner', $me['role']);
        $this->assertSame('Platform Owner', $me['role_name']);
        $this->assertNotEmpty($me['permissions']);
    }

    public function test_staff_roles_list_excludes_platform_roles(): void
    {
        $token = $this->withHeader('X-Tenant', 'demo')
            ->postJson('/api/v1/staff/auth/login', [
                'email' => 'owner@demo.local',
                'password' => 'password',
            ])
            ->json('data.token');

        $roles = $this->withHeader('X-Tenant', 'demo')
            ->withToken($token)
            ->getJson('/api/v1/staff/roles')
            ->assertOk()
            ->json('data');

        $this->assertFalse(collect($roles)->contains(fn ($r) => str_starts_with($r['code'], 'platform_')));
        $this->assertTrue(collect($roles)->contains(fn ($r) => $r['code'] === 'tenant_owner'));
    }
}
