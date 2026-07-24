<?php

namespace Tests\Feature\Api\V1;

use App\Domain\Organization\Models\Branch;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ReportsApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    public function test_dashboard_and_reports_are_available_to_owner(): void
    {
        $token = $this->staffToken();
        $branch = Branch::query()->where('code', 'HQ')->firstOrFail();

        $this->staff($token, $branch)
            ->getJson('/api/v1/staff/reports/dashboard')
            ->assertOk()
            ->assertJsonStructure([
                'data' => [
                    'kpis' => [
                        'open_jobs',
                        'appointments_today',
                        'revenue_today',
                        'revenue_mtd',
                        'receivables',
                        'low_stock_alerts',
                    ],
                    'aging_buckets',
                    'recent_work_orders',
                ],
            ]);

        $this->staff($token, $branch)
            ->getJson('/api/v1/staff/reports/work-order-aging')
            ->assertOk()
            ->assertJsonStructure(['data' => ['summary', 'rows', 'advisor_productivity']]);

        $this->staff($token, $branch)
            ->getJson('/api/v1/staff/reports/sales?from='.now()->subDays(30)->toDateString().'&to='.now()->toDateString())
            ->assertOk()
            ->assertJsonStructure(['data' => ['totals', 'by_branch', 'by_advisor', 'rows']]);

        $this->staff($token, $branch)
            ->getJson('/api/v1/staff/reports/customers?from='.now()->subDays(30)->toDateString().'&to='.now()->toDateString())
            ->assertOk()
            ->assertJsonStructure(['data' => ['totals', 'rows']]);

        $this->staff($token, $branch)
            ->getJson('/api/v1/staff/reports/inventory/valuation')
            ->assertOk()
            ->assertJsonStructure(['data' => ['totals', 'rows']]);

        $this->staff($token, $branch)
            ->getJson('/api/v1/staff/reports/inventory/movements')
            ->assertOk()
            ->assertJsonStructure(['data' => ['by_type', 'rows']]);

        $csv = $this->staff($token, $branch)
            ->get('/api/v1/staff/reports/export/sales');

        $csv->assertOk();
        $this->assertStringContainsString('text/csv', (string) $csv->headers->get('content-type'));
        $this->assertStringContainsString('invoice_number', $csv->streamedContent());
    }

    public function test_reports_require_permission(): void
    {
        $tenantId = 1;
        $branch = Branch::query()->where('code', 'HQ')->firstOrFail();
        $techRole = \App\Domain\Identity\Models\Role::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('code', 'technician')
            ->firstOrFail();

        $user = \App\Domain\Identity\Models\StaffUser::query()->withoutGlobalScopes()->create([
            'uuid' => (string) \Illuminate\Support\Str::uuid(),
            'tenant_id' => $tenantId,
            'name' => 'Floor Tech',
            'email' => 'tech-reports@demo.local',
            'password' => 'password',
            'status' => \App\Domain\Identity\Enums\StaffUserStatus::Active,
            'default_branch_id' => $branch->id,
        ]);
        $user->roles()->sync([$techRole->id]);
        $user->branches()->sync([$branch->id => ['is_primary' => true]]);

        $token = $this->withHeader('X-Tenant', 'demo')
            ->postJson('/api/v1/staff/auth/login', [
                'email' => 'tech-reports@demo.local',
                'password' => 'password',
            ])
            ->json('data.token');

        $this->staff($token, $branch)
            ->getJson('/api/v1/staff/reports/dashboard')
            ->assertForbidden();
    }

    protected function staff(string $token, Branch $branch)
    {
        return $this->withHeaders([
            'X-Tenant' => 'demo',
            'X-Branch-Id' => $branch->uuid,
            'Authorization' => "Bearer {$token}",
        ]);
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
