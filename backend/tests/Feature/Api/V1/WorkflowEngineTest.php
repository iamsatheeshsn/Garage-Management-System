<?php

namespace Tests\Feature\Api\V1;

use App\Domain\Inventory\Models\Part;
use App\Domain\Organization\Models\Branch;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class WorkflowEngineTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    public function test_full_pipeline_appointment_to_delivery(): void
    {
        $token = $this->staffToken();
        $branch = Branch::query()->where('code', 'HQ')->firstOrFail();

        $customer = $this->staff($token, $branch)
            ->postJson('/api/v1/staff/customers', ['display_name' => 'Workflow Customer', 'phone' => '555-9000'])
            ->assertCreated()
            ->json('data');

        $vehicle = $this->staff($token, $branch)
            ->postJson('/api/v1/staff/vehicles', [
                'customer_uuid' => $customer['uuid'],
                'plate_no' => 'WF-01-TEST',
                'make' => 'Hyundai',
            ])
            ->assertCreated()
            ->json('data');

        $appt = $this->staff($token, $branch)
            ->postJson('/api/v1/staff/appointments', [
                'customer_uuid' => $customer['uuid'],
                'vehicle_uuid' => $vehicle['uuid'],
                'scheduled_start' => now()->addHours(2)->toIso8601String(),
            ])
            ->assertCreated()
            ->json('data');

        $this->staff($token, $branch)
            ->postJson("/api/v1/staff/appointments/{$appt['uuid']}/confirm")
            ->assertOk();

        $checkIn = $this->staff($token, $branch)
            ->postJson("/api/v1/staff/appointments/{$appt['uuid']}/check-in", [
                'complaint' => 'Brake noise',
            ])
            ->assertOk()
            ->json('data');

        $woUuid = $checkIn['work_order']['uuid'];

        $board = $this->staff($token, $branch)
            ->getJson('/api/v1/staff/workflow/board')
            ->assertOk()
            ->json('data');

        $this->assertNotEmpty($board['stages']);

        $this->staff($token, $branch)
            ->postJson("/api/v1/staff/workflow/work-orders/{$woUuid}/actions/start_inspection")
            ->assertOk()
            ->assertJsonPath('data.work_order.status', 'inspection');

        $this->staff($token, $branch)
            ->postJson("/api/v1/staff/workflow/work-orders/{$woUuid}/actions/complete_inspection", [
                'inspection_notes' => 'Pads worn',
                'needs_estimate' => true,
                'checklist' => [
                    ['label' => 'Brakes', 'result' => 'attention'],
                    ['label' => 'Lights', 'result' => 'ok'],
                ],
            ])
            ->assertOk()
            ->assertJsonPath('data.work_order.status', 'estimate_pending')
            ->assertJsonPath('data.stage.code', 'work_order');

        $this->staff($token, $branch)
            ->putJson("/api/v1/staff/work-orders/{$woUuid}/lines", [
                'lines' => [[
                    'line_type' => 'service',
                    'description' => 'Brake service',
                    'qty' => 1,
                    'unit_price' => 2500,
                    'tax_amount' => 0,
                ]],
            ])
            ->assertOk();

        $this->staff($token, $branch)
            ->postJson("/api/v1/staff/workflow/work-orders/{$woUuid}/actions/approve_estimate", [
                'request_parts' => true,
            ])
            ->assertOk()
            ->assertJsonPath('data.work_order.status', 'parts_pending');

        $part = Part::query()->withoutGlobalScopes()->create([
            'uuid' => (string) \Illuminate\Support\Str::uuid(),
            'tenant_id' => $branch->tenant_id,
            'sku' => 'PAD-WF',
            'name' => 'Brake Pads',
            'uom' => 'pcs',
            'default_sell_price' => 800,
            'is_active' => true,
        ]);

        $this->staff($token, $branch)
            ->postJson('/api/v1/staff/stock/receipts', [
                'part_uuid' => $part->uuid,
                'qty' => 5,
                'unit_cost' => 400,
            ])
            ->assertCreated();

        $this->staff($token, $branch)
            ->postJson("/api/v1/staff/workflow/work-orders/{$woUuid}/actions/issue_part", [
                'part_uuid' => $part->uuid,
                'qty' => 1,
                'unit_price' => 800,
            ])
            ->assertOk();

        $this->staff($token, $branch)
            ->postJson("/api/v1/staff/workflow/work-orders/{$woUuid}/actions/parts_ready")
            ->assertOk()
            ->assertJsonPath('data.work_order.status', 'in_progress')
            ->assertJsonPath('data.stage.code', 'service');

        $this->staff($token, $branch)
            ->postJson("/api/v1/staff/workflow/work-orders/{$woUuid}/actions/submit_qa")
            ->assertOk()
            ->assertJsonPath('data.stage.code', 'qa');

        $this->staff($token, $branch)
            ->postJson("/api/v1/staff/workflow/work-orders/{$woUuid}/actions/pass_qa", [
                'qa_notes' => 'Road test OK',
            ])
            ->assertOk()
            ->assertJsonPath('data.work_order.status', 'ready')
            ->assertJsonPath('data.stage.code', 'billing');

        $this->staff($token, $branch)
            ->postJson("/api/v1/staff/workflow/work-orders/{$woUuid}/actions/create_invoice")
            ->assertCreated();

        $this->staff($token, $branch)
            ->postJson("/api/v1/staff/workflow/work-orders/{$woUuid}/actions/deliver")
            ->assertOk()
            ->assertJsonPath('data.work_order.status', 'delivered')
            ->assertJsonPath('data.stage.code', 'delivery');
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
