<?php

namespace Tests\Feature\Api\V1;

use App\Domain\Identity\Enums\StaffUserStatus;
use App\Domain\Identity\Models\Role;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Identity\Services\RbacService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class RbacTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    public function test_owner_can_list_permissions_and_roles(): void
    {
        $token = $this->ownerToken();

        $this->withHeader('X-Tenant', 'demo')
            ->withToken($token)
            ->getJson('/api/v1/staff/permissions')
            ->assertOk()
            ->assertJsonStructure(['data' => ['grouped', 'codes']]);

        $roles = $this->withHeader('X-Tenant', 'demo')
            ->withToken($token)
            ->getJson('/api/v1/staff/roles')
            ->assertOk()
            ->json('data');

        $this->assertNotEmpty($roles);
        $this->assertTrue(collect($roles)->contains(fn ($r) => $r['code'] === 'tenant_owner' && $r['is_locked'] === true));
    }

    public function test_owner_role_permissions_are_locked(): void
    {
        $token = $this->ownerToken();

        $ownerRole = Role::query()->withoutGlobalScopes()
            ->where('code', 'tenant_owner')
            ->firstOrFail();

        $this->withHeader('X-Tenant', 'demo')
            ->withToken($token)
            ->putJson('/api/v1/staff/roles/'.$ownerRole->uuid.'/permissions', [
                'permissions' => ['customers.read'],
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'OWNER_ROLE_LOCKED');
    }

    public function test_can_toggle_permissions_on_non_owner_system_role(): void
    {
        $token = $this->ownerToken();

        $advisor = Role::query()->withoutGlobalScopes()
            ->where('code', 'service_advisor')
            ->firstOrFail();

        $this->withHeader('X-Tenant', 'demo')
            ->withToken($token)
            ->putJson('/api/v1/staff/roles/'.$advisor->uuid.'/permissions', [
                'permissions' => ['customers.read', 'customers.write', 'vehicles.read'],
            ])
            ->assertOk()
            ->assertJsonPath('data.code', 'service_advisor');

        $advisor->refresh()->load('permissions');
        $this->assertEqualsCanonicalizing(
            ['customers.read', 'customers.write', 'vehicles.read'],
            $advisor->permissions->pluck('code')->all()
        );
    }

    public function test_can_assign_roles_to_staff_user(): void
    {
        $token = $this->ownerToken();
        $tenantId = 1;

        $hq = \App\Domain\Organization\Models\Branch::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->firstOrFail();

        $techRole = Role::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('code', 'technician')
            ->firstOrFail();

        $user = StaffUser::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'name' => 'Tech User',
            'email' => 'tech@demo.local',
            'password' => 'password',
            'status' => StaffUserStatus::Active,
            'default_branch_id' => $hq->id,
        ]);
        $user->roles()->sync([$techRole->id]);
        $user->branches()->sync([$hq->id => ['is_primary' => true]]);

        $this->withHeader('X-Tenant', 'demo')
            ->withToken($token)
            ->putJson('/api/v1/staff/users/'.$user->uuid.'/roles', [
                'role_codes' => ['cashier', 'receptionist'],
            ])
            ->assertOk()
            ->assertJsonPath('data.email', 'tech@demo.local');

        $codes = $user->fresh()->roles()->withoutGlobalScopes()->pluck('code')->all();
        $this->assertEqualsCanonicalizing(['cashier', 'receptionist'], $codes);
    }

    public function test_cannot_remove_last_tenant_owner_role(): void
    {
        $token = $this->ownerToken();

        $owner = StaffUser::query()->withoutGlobalScopes()
            ->where('email', 'owner@demo.local')
            ->firstOrFail();

        $this->withHeader('X-Tenant', 'demo')
            ->withToken($token)
            ->putJson('/api/v1/staff/users/'.$owner->uuid.'/roles', [
                'role_codes' => ['cashier'],
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'LAST_OWNER_PROTECTED');
    }

    public function test_staff_without_roles_manage_cannot_update_role_permissions(): void
    {
        $tenantId = 1;
        $hq = \App\Domain\Organization\Models\Branch::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->firstOrFail();

        $cashierRole = Role::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('code', 'cashier')
            ->firstOrFail();

        $cashier = StaffUser::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'name' => 'Cashier',
            'email' => 'cashier@demo.local',
            'password' => 'password',
            'status' => StaffUserStatus::Active,
            'default_branch_id' => $hq->id,
        ]);
        $cashier->roles()->sync([$cashierRole->id]);
        $cashier->branches()->sync([$hq->id => ['is_primary' => true]]);

        $token = $this->withHeader('X-Tenant', 'demo')
            ->postJson('/api/v1/staff/auth/login', [
                'email' => 'cashier@demo.local',
                'password' => 'password',
            ])
            ->json('data.token');

        $advisor = Role::query()->withoutGlobalScopes()
            ->where('code', 'service_advisor')
            ->firstOrFail();

        $this->withHeader('X-Tenant', 'demo')
            ->withToken($token)
            ->putJson('/api/v1/staff/roles/'.$advisor->uuid.'/permissions', [
                'permissions' => ['customers.read'],
            ])
            ->assertForbidden();
    }

    protected function ownerToken(): string
    {
        return $this->withHeader('X-Tenant', 'demo')
            ->postJson('/api/v1/staff/auth/login', [
                'email' => 'owner@demo.local',
                'password' => 'password',
            ])
            ->json('data.token');
    }
}
