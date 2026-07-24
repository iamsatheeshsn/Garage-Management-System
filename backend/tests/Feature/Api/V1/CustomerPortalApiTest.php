<?php

namespace Tests\Feature\Api\V1;

use App\Domain\Organization\Models\Branch;
use App\Domain\Vehicle\Models\Vehicle;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CustomerPortalApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    public function test_customer_can_login_list_vehicles_and_book_appointment(): void
    {
        $login = $this->withHeader('X-Tenant', 'demo')
            ->postJson('/api/v1/customer/auth/login', [
                'email' => 'customer@demo.local',
                'password' => 'password',
            ])
            ->assertOk()
            ->assertJsonPath('data.user.email', 'customer@demo.local');

        $token = $login->json('data.token');

        $vehicles = $this->withHeader('X-Tenant', 'demo')
            ->withToken($token)
            ->getJson('/api/v1/customer/vehicles')
            ->assertOk()
            ->json('data');

        $this->assertNotEmpty($vehicles);

        $branch = Branch::query()->where('code', 'HQ')->firstOrFail();
        $vehicleUuid = $vehicles[0]['uuid'];

        $this->withHeader('X-Tenant', 'demo')
            ->withToken($token)
            ->postJson('/api/v1/customer/appointments', [
                'branch_uuid' => $branch->uuid,
                'vehicle_uuid' => $vehicleUuid,
                'scheduled_start' => now()->addDay()->toIso8601String(),
                'notes' => 'Oil change please',
            ])
            ->assertCreated()
            ->assertJsonPath('data.status', 'requested');

        $this->withHeader('X-Tenant', 'demo')
            ->withToken($token)
            ->getJson('/api/v1/customer/appointments')
            ->assertOk()
            ->assertJsonPath('data.0.vehicle.plate_no', Vehicle::query()->where('uuid', $vehicleUuid)->value('plate_no'));
    }

    public function test_customer_can_change_password(): void
    {
        $login = $this->withHeader('X-Tenant', 'demo')
            ->postJson('/api/v1/customer/auth/login', [
                'email' => 'customer@demo.local',
                'password' => 'password',
            ])
            ->assertOk();

        $token = $login->json('data.token');

        $this->withHeader('X-Tenant', 'demo')
            ->withToken($token)
            ->getJson('/api/v1/customer/auth/password-policy')
            ->assertOk()
            ->assertJsonStructure(['data' => ['policy' => ['min_length', 'require_uppercase', 'require_number', 'require_special']]]);

        $this->withHeader('X-Tenant', 'demo')
            ->withToken($token)
            ->putJson('/api/v1/customer/auth/password', [
                'current_password' => 'password',
                'password' => 'Password12',
                'password_confirmation' => 'Password12',
                'logout_other_devices' => false,
            ])
            ->assertOk()
            ->assertJsonPath('data.message', 'Password updated successfully.');

        $this->withHeader('X-Tenant', 'demo')
            ->postJson('/api/v1/customer/auth/login', [
                'email' => 'customer@demo.local',
                'password' => 'Password12',
            ])
            ->assertOk();
    }
}
