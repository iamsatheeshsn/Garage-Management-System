<?php

namespace Tests\Feature\Api\V1;

use App\Domain\Organization\Models\Branch;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ModuleApisTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    public function test_customer_vehicle_appointment_work_order_stock_invoice_flow(): void
    {
        $token = $this->staffToken();
        $branch = Branch::query()->where('code', 'HQ')->firstOrFail();

        $customer = $this->staff($token, $branch)
            ->postJson('/api/v1/staff/customers', [
                'display_name' => 'Ada Lovelace',
                'phone' => '555-0100',
                'email' => 'ada@example.com',
            ])
            ->assertCreated()
            ->json('data');

        $vehicle = $this->staff($token, $branch)
            ->postJson('/api/v1/staff/vehicles', [
                'customer_uuid' => $customer['uuid'],
                'plate_no' => 'KA-01-AB-1234',
                'make' => 'Toyota',
                'model' => 'Corolla',
            ])
            ->assertCreated()
            ->json('data');

        $tax = $this->staff($token, $branch)
            ->postJson('/api/v1/staff/tax-rates', [
                'code' => 'GST18',
                'name' => 'GST 18%',
                'rate_percent' => 18,
            ])
            ->assertCreated()
            ->json('data');

        $service = $this->staff($token, $branch)
            ->postJson('/api/v1/staff/services', [
                'code' => 'OIL',
                'name' => 'Oil Change',
                'default_price' => 1200,
                'tax_rate_uuid' => $tax['uuid'],
                'duration_minutes' => 60,
            ])
            ->assertCreated()
            ->json('data');

        $appointment = $this->staff($token, $branch)
            ->postJson('/api/v1/staff/appointments', [
                'customer_uuid' => $customer['uuid'],
                'vehicle_uuid' => $vehicle['uuid'],
                'service_uuid' => $service['uuid'],
                'scheduled_start' => now()->addDay()->toIso8601String(),
            ])
            ->assertCreated()
            ->json('data');

        $this->staff($token, $branch)
            ->postJson("/api/v1/staff/appointments/{$appointment['uuid']}/confirm")
            ->assertOk()
            ->assertJsonPath('data.status', 'confirmed');

        $checkIn = $this->staff($token, $branch)
            ->postJson("/api/v1/staff/appointments/{$appointment['uuid']}/check-in", [
                'odometer_in' => 42000,
                'complaint' => 'Routine service',
            ])
            ->assertOk()
            ->json('data');

        $woUuid = $checkIn['work_order']['uuid'];

        $this->staff($token, $branch)
            ->putJson("/api/v1/staff/work-orders/{$woUuid}/lines", [
                'lines' => [
                    [
                        'line_type' => 'service',
                        'description' => 'Oil Change',
                        'qty' => 1,
                        'unit_price' => 1200,
                        'tax_amount' => 216,
                        'service_uuid' => $service['uuid'],
                    ],
                ],
            ])
            ->assertOk();

        $this->assertEquals(1416, (float) $this->staff($token, $branch)
            ->getJson("/api/v1/staff/work-orders/{$woUuid}")
            ->json('data.lines.0.line_total'));

        foreach (['inspection', 'in_progress', 'qc', 'ready'] as $status) {
            $this->staff($token, $branch)
                ->postJson("/api/v1/staff/work-orders/{$woUuid}/transition", [
                    'to_status' => $status,
                ])
                ->assertOk()
                ->assertJsonPath('data.status', $status);
        }

        $part = $this->staff($token, $branch)
            ->postJson('/api/v1/staff/parts', [
                'sku' => 'OIL-5W30',
                'name' => 'Engine Oil 5W30',
                'default_sell_price' => 450,
            ])
            ->assertCreated()
            ->json('data');

        $receipt = $this->staff($token, $branch)
            ->postJson('/api/v1/staff/stock/receipts', [
                'part_uuid' => $part['uuid'],
                'qty' => 10,
                'unit_cost' => 300,
            ])
            ->assertCreated()
            ->json('data');
        $this->assertEquals(10, (float) $receipt['qty_on_hand']);

        $issue = $this->staff($token, $branch)
            ->postJson('/api/v1/staff/stock/issues', [
                'part_uuid' => $part['uuid'],
                'qty' => 2,
                'work_order_uuid' => $woUuid,
            ])
            ->assertOk()
            ->json('data');
        $this->assertEquals(8, (float) $issue['qty_on_hand']);

        $invoice = $this->staff($token, $branch)
            ->postJson("/api/v1/staff/work-orders/{$woUuid}/invoice")
            ->assertCreated()
            ->json('data');

        $this->assertSame('posted', $invoice['status']);
        $this->assertEquals(1416, (float) $invoice['total']);

        $this->staff($token, $branch)
            ->postJson("/api/v1/staff/invoices/{$invoice['uuid']}/payments", [
                'amount' => 1416,
                'method' => 'cash',
                'idempotency_key' => 'pay-demo-1',
            ])
            ->assertCreated()
            ->assertJsonPath('data.invoice.status', 'paid');
    }

    public function test_negative_stock_blocked_by_default(): void
    {
        $token = $this->staffToken();
        $branch = Branch::query()->where('code', 'HQ')->firstOrFail();

        $part = $this->staff($token, $branch)
            ->postJson('/api/v1/staff/parts', [
                'sku' => 'PAD-F',
                'name' => 'Front Pads',
            ])
            ->assertCreated()
            ->json('data');

        $this->staff($token, $branch)
            ->postJson('/api/v1/staff/stock/issues', [
                'part_uuid' => $part['uuid'],
                'qty' => 1,
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'STOCK_INSUFFICIENT');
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
