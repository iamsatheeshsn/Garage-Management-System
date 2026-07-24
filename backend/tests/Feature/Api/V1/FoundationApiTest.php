<?php

namespace Tests\Feature\Api\V1;

use App\Domain\Organization\Enums\BranchStatus;
use App\Domain\Organization\Models\Branch;
use App\Domain\Tenancy\Enums\TenantStatus;
use App\Domain\Tenancy\Models\Plan;
use App\Domain\Tenancy\Models\Tenant;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class FoundationApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_health_endpoint_returns_ok(): void
    {
        $this->getJson('/api/v1/health')
            ->assertOk()
            ->assertJsonPath('data.service', 'gms-api')
            ->assertJsonPath('data.status', 'ok');
    }

    public function test_tenant_bootstrap_requires_tenant_context(): void
    {
        $this->getJson('/api/v1/public/tenant')
            ->assertNotFound()
            ->assertJsonPath('error.code', 'TENANT_NOT_FOUND');
    }

    public function test_tenant_bootstrap_returns_tenant_profile(): void
    {
        $plan = Plan::query()->create([
            'uuid' => (string) Str::uuid(),
            'code' => 'starter',
            'name' => 'Starter',
            'max_branches' => 1,
            'max_users' => 5,
            'max_storage_mb' => 1024,
            'is_active' => true,
        ]);

        $tenant = Tenant::query()->create([
            'uuid' => (string) Str::uuid(),
            'slug' => 'acme',
            'legal_name' => 'Acme Garage',
            'status' => TenantStatus::Active,
            'plan_id' => $plan->id,
            'timezone' => 'UTC',
            'currency_code' => 'INR',
            'locale' => 'en',
        ]);

        Branch::query()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenant->id,
            'code' => 'HQ',
            'name' => 'Main',
            'status' => BranchStatus::Active,
        ]);

        $this->withHeader('X-Tenant', 'acme')
            ->getJson('/api/v1/public/tenant')
            ->assertOk()
            ->assertJsonPath('data.slug', 'acme')
            ->assertJsonPath('data.legal_name', 'Acme Garage');
    }
}
