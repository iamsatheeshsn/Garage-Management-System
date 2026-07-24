<?php

namespace App\Http\Controllers\Api\V1\Customer;

use App\Domain\Identity\Models\CustomerUser;
use App\Domain\Organization\Enums\BranchStatus;
use App\Domain\Organization\Models\Branch;
use App\Domain\Scheduling\Enums\AppointmentStatus;
use App\Domain\Scheduling\Models\Appointment;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Domain\Vehicle\Models\Vehicle;
use App\Http\Controllers\Api\V1\Customer\Concerns\ResolvesLinkedCustomer;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class AppointmentController extends Controller
{
    use ResolvesLinkedCustomer;

    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        /** @var CustomerUser $user */
        $user = $request->user();
        $customer = $this->requireCustomer($user);
        if ($customer instanceof JsonResponse) {
            return $customer;
        }

        $rows = Appointment::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())
            ->where('customer_id', $customer->id)
            ->with('vehicle')
            ->orderByDesc('scheduled_start')
            ->limit(50)
            ->get()
            ->map(fn (Appointment $a) => $this->transform($a));

        return ApiResponse::success($rows);
    }

    public function store(Request $request, TenantContext $ctx): JsonResponse
    {
        /** @var CustomerUser $user */
        $user = $request->user();
        $customer = $this->requireCustomer($user);
        if ($customer instanceof JsonResponse) {
            return $customer;
        }

        $data = $request->validate([
            'branch_uuid' => ['required', 'uuid'],
            'vehicle_uuid' => ['required', 'uuid'],
            'scheduled_start' => ['required', 'date', 'after:now'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $branch = Branch::query()->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())
            ->where('uuid', $data['branch_uuid'])
            ->where('status', BranchStatus::Active)
            ->first();

        if (! $branch) {
            return ApiResponse::error('Branch not found.', 'BRANCH_NOT_FOUND', 404);
        }

        $vehicle = Vehicle::query()->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())
            ->where('customer_id', $customer->id)
            ->where('uuid', $data['vehicle_uuid'])
            ->first();

        if (! $vehicle) {
            return ApiResponse::error('Vehicle not found.', 'VEHICLE_NOT_FOUND', 404);
        }

        $row = Appointment::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $ctx->id(),
            'branch_id' => $branch->id,
            'customer_id' => $customer->id,
            'vehicle_id' => $vehicle->id,
            'status' => AppointmentStatus::Requested,
            'scheduled_start' => $data['scheduled_start'],
            'source' => 'customer_portal',
            'notes' => $data['notes'] ?? null,
        ]);

        return ApiResponse::success($this->transform($row->load('vehicle')), status: 201);
    }

    protected function transform(Appointment $a): array
    {
        return [
            'uuid' => $a->uuid,
            'status' => $a->status->value,
            'scheduled_start' => $a->scheduled_start?->toIso8601String(),
            'scheduled_end' => $a->scheduled_end?->toIso8601String(),
            'notes' => $a->notes,
            'source' => $a->source,
            'vehicle' => $a->relationLoaded('vehicle') && $a->vehicle ? [
                'uuid' => $a->vehicle->uuid,
                'plate_no' => $a->vehicle->plate_no,
            ] : null,
        ];
    }
}
