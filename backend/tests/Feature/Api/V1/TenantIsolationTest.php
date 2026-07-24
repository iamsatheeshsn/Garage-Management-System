<?php

namespace Tests\Feature\Api\V1;

use App\Domain\Organization\Models\Branch;
use App\Domain\Tenancy\Models\Tenant;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Tests\TestCase;

/**
 * Architecture mandate: automated cross-tenant access must fail.
 */
class TenantIsolationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
        $this->resetAuth();
    }

    public function test_staff_cannot_read_another_tenants_customer(): void
    {
        $demoBranch = Branch::query()->where('code', 'HQ')->firstOrFail();
        $demoToken = $this->staffToken('demo', 'owner@demo.local', 'password');

        $demoCustomer = $this->asStaff('demo', $demoToken, $demoBranch->uuid)
            ->postJson('/api/v1/staff/customers', [
                'display_name' => 'Demo Only Customer',
                'email' => 'secret@demo.example',
            ])
            ->assertCreated()
            ->json('data');

        $this->provisionTenant('acme', 'owner@acme.local');

        $acmeToken = $this->staffToken('acme', 'owner@acme.local', 'password123');
        $acmeTenantId = Tenant::query()->where('slug', 'acme')->value('id');
        $acmeBranch = Branch::query()->withoutGlobalScopes()
            ->where('tenant_id', $acmeTenantId)
            ->firstOrFail();

        $this->asStaff('acme', $acmeToken, $acmeBranch->uuid)
            ->getJson('/api/v1/staff/customers/'.$demoCustomer['uuid'])
            ->assertNotFound()
            ->assertJsonPath('error.code', 'NOT_FOUND');

        $list = $this->asStaff('acme', $acmeToken, $acmeBranch->uuid)
            ->getJson('/api/v1/staff/customers')
            ->assertOk()
            ->json('data');

        $this->assertFalse(
            collect($list)->contains(fn ($row) => ($row['uuid'] ?? null) === $demoCustomer['uuid'])
        );
    }

    public function test_staff_token_cannot_call_customer_realm(): void
    {
        $token = $this->staffToken('demo', 'owner@demo.local', 'password');

        $this->resetAuth();
        $this->withToken($token)
            ->withHeader('X-Tenant', 'demo')
            ->getJson('/api/v1/customer/auth/me')
            ->assertUnauthorized()
            ->assertJsonPath('error.code', 'REALM_UNAUTHORIZED');
    }

    public function test_customer_token_cannot_call_staff_realm(): void
    {
        $this->resetAuth();
        $token = $this->withHeader('X-Tenant', 'demo')
            ->postJson('/api/v1/customer/auth/login', [
                'email' => 'customer@demo.local',
                'password' => 'password',
            ])
            ->assertOk()
            ->json('data.token');

        $this->resetAuth();
        $this->withToken($token)
            ->withHeader('X-Tenant', 'demo')
            ->getJson('/api/v1/staff/auth/me')
            ->assertUnauthorized()
            ->assertJsonPath('error.code', 'REALM_UNAUTHORIZED');
    }

    public function test_wrong_tenant_header_with_valid_token_is_rejected(): void
    {
        $demoToken = $this->staffToken('demo', 'owner@demo.local', 'password');
        $this->provisionTenant('beta', 'owner@beta.local');

        $this->resetAuth();
        $this->withToken($demoToken)
            ->withHeader('X-Tenant', 'beta')
            ->getJson('/api/v1/staff/customers')
            ->assertForbidden()
            ->assertJsonPath('error.code', 'TENANT_MISMATCH');
    }

    protected function resetAuth(): void
    {
        $this->defaultHeaders = [];
        Auth::forgetGuards();
    }

    protected function provisionTenant(string $slug, string $ownerEmail): void
    {
        $this->resetAuth();

        $platformToken = $this->postJson('/api/v1/platform/auth/login', [
            'email' => 'platform@gms.local',
            'password' => 'password',
        ])
            ->assertOk()
            ->json('data.token');

        $this->resetAuth();
        $this->withToken($platformToken)
            ->postJson('/api/v1/platform/tenants', [
                'slug' => $slug,
                'legal_name' => strtoupper($slug).' Motors',
                'plan_code' => 'starter',
                'owner_name' => strtoupper($slug).' Owner',
                'owner_email' => $ownerEmail,
                'owner_password' => 'password123',
            ])
            ->assertCreated();
    }

    protected function staffToken(string $tenant, string $email, string $password): string
    {
        $this->resetAuth();

        return $this->withHeader('X-Tenant', $tenant)
            ->postJson('/api/v1/staff/auth/login', [
                'email' => $email,
                'password' => $password,
            ])
            ->assertOk()
            ->json('data.token');
    }

    protected function asStaff(string $tenant, string $token, string $branchUuid): self
    {
        $this->resetAuth();

        return $this->withToken($token)
            ->withHeaders([
                'X-Tenant' => $tenant,
                'X-Branch-Id' => $branchUuid,
            ]);
    }
}
