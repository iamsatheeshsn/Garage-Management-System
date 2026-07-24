<?php

namespace Tests\Feature\Api\V1;

use App\Domain\Identity\Enums\StaffUserStatus;
use App\Domain\Organization\Models\Branch;
use App\Domain\Shared\Models\AuditLog;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class StaffAuditLogsApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    public function test_owner_can_list_and_view_tenant_audit_logs(): void
    {
        $token = $this->staffToken();
        $branch = Branch::query()->where('code', 'HQ')->firstOrFail();

        AuditLog::query()->create([
            'tenant_id' => 1,
            'actor_type' => 'staff_user',
            'actor_id' => 1,
            'action' => 'staff.login',
            'entity_type' => null,
            'entity_id' => null,
            'before_json' => null,
            'after_json' => ['ok' => true],
            'ip_address' => '127.0.0.1',
            'user_agent' => 'PHPUnit',
            'created_at' => now(),
        ]);

        $list = $this->staff($token, $branch)
            ->getJson('/api/v1/staff/audit/logs')
            ->assertOk()
            ->assertJsonStructure([
                'data' => [
                    'summary' => ['total', 'today', 'logins', 'unique_actors'],
                    'actions',
                    'actor_types',
                    'logs',
                ],
                'meta' => ['current_page', 'total'],
            ]);

        $this->assertGreaterThanOrEqual(1, count($list->json('data.logs')));
        $id = $list->json('data.logs.0.id');

        $this->staff($token, $branch)
            ->getJson('/api/v1/staff/audit/logs/'.$id)
            ->assertOk()
            ->assertJsonPath('data.id', $id)
            ->assertJsonStructure(['data' => ['before', 'after']]);
    }

    public function test_audit_logs_require_permission(): void
    {
        $tenantId = 1;
        $branch = Branch::query()->where('code', 'HQ')->firstOrFail();
        $techRole = \App\Domain\Identity\Models\Role::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('code', 'technician')
            ->firstOrFail();

        $user = \App\Domain\Identity\Models\StaffUser::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'name' => 'Tech No Audit',
            'email' => 'tech-no-audit@demo.local',
            'password' => 'password',
            'status' => StaffUserStatus::Active,
            'default_branch_id' => $branch->id,
        ]);
        $user->roles()->sync([$techRole->id]);
        $user->branches()->sync([$branch->id => ['is_primary' => true]]);

        $token = $this->withHeader('X-Tenant', 'demo')
            ->postJson('/api/v1/staff/auth/login', [
                'email' => 'tech-no-audit@demo.local',
                'password' => 'password',
            ])
            ->json('data.token');

        $this->staff($token, $branch)
            ->getJson('/api/v1/staff/audit/logs')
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
