<?php

namespace App\Http\Controllers\Api\V1\Staff\Scheduling;

use App\Domain\Catalog\Models\ServiceItem;
use App\Domain\Catalog\Models\ServicePackage;
use App\Domain\Crm\Models\Customer;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Organization\Services\NumberSeriesService;
use App\Domain\Scheduling\Enums\AppointmentStatus;
use App\Domain\Scheduling\Models\Appointment;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Domain\Vehicle\Models\Vehicle;
use App\Domain\WorkOrder\Enums\WorkOrderStatus;
use App\Domain\WorkOrder\Models\WorkOrder;
use App\Http\Controllers\Api\V1\Staff\Concerns\ResolvesStaffBranch;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AppointmentController extends Controller
{
    use ResolvesStaffBranch;

    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $from = is_string($request->query('from')) ? trim($request->query('from')) : '';
        $to = is_string($request->query('to')) ? trim($request->query('to')) : '';

        $q = Appointment::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with([
                'customer' => fn ($rel) => $rel->withoutGlobalScopes(),
                'vehicle' => fn ($rel) => $rel->withoutGlobalScopes(),
                'workOrder' => fn ($rel) => $rel->withoutGlobalScopes(),
            ])
            ->orderByDesc('scheduled_start');

        if ($branchId = app(\App\Domain\Organization\Services\BranchContext::class)->id()) {
            $q->where('branch_id', $branchId);
        }

        if ($status !== '' && in_array($status, array_column(AppointmentStatus::cases(), 'value'), true)) {
            $q->where('status', $status);
        }

        if ($from !== '') {
            $q->where('scheduled_start', '>=', $from);
        }
        if ($to !== '') {
            $q->where('scheduled_start', '<=', $to.' 23:59:59');
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $q->where(function ($query) use ($term) {
                $query->where('notes', 'like', $term)
                    ->orWhereHas('customer', function ($cq) use ($term) {
                        $cq->withoutGlobalScopes()->where('display_name', 'like', $term);
                    })
                    ->orWhereHas('vehicle', function ($vq) use ($term) {
                        $vq->withoutGlobalScopes()->where(function ($inner) use ($term) {
                            $inner->where('plate_no', 'like', $term)
                                ->orWhere('plate_no_normalized', 'like', $term);
                        });
                    });
            });
        }

        $items = $q->paginate(min((int) $request->query('per_page', 10), 100));

        $base = Appointment::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        if ($branchId = app(\App\Domain\Organization\Services\BranchContext::class)->id()) {
            $base->where('branch_id', $branchId);
        }

        $summary = [
            'total' => (clone $base)->count(),
            'requested' => (clone $base)->where('status', AppointmentStatus::Requested->value)->count(),
            'confirmed' => (clone $base)->where('status', AppointmentStatus::Confirmed->value)->count(),
            'checked_in' => (clone $base)->where('status', AppointmentStatus::CheckedIn->value)->count(),
            'cancelled' => (clone $base)->where('status', AppointmentStatus::Cancelled->value)->count(),
            'today' => (clone $base)->whereDate('scheduled_start', now()->toDateString())->count(),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (Appointment $a) => $this->transform($a))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'status' => $status !== '' ? $status : null,
                    'from' => $from !== '' ? $from : null,
                    'to' => $to !== '' ? $to : null,
                    'q' => $search !== '' ? $search : null,
                ],
            ]
        );
    }

    public function calendar(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $data = $request->validate([
            'from' => ['required', 'date'],
            'to' => ['required', 'date', 'after_or_equal:from'],
            'status' => ['nullable', 'string'],
        ]);

        $from = $data['from'];
        $to = $data['to'];
        $status = isset($data['status']) && is_string($data['status']) ? trim($data['status']) : '';

        $q = Appointment::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('scheduled_start', '>=', $from)
            ->where('scheduled_start', '<=', $to.' 23:59:59')
            ->with([
                'customer' => fn ($rel) => $rel->withoutGlobalScopes(),
                'vehicle' => fn ($rel) => $rel->withoutGlobalScopes(),
                'workOrder' => fn ($rel) => $rel->withoutGlobalScopes(),
            ])
            ->orderBy('scheduled_start');

        if ($branchId = app(\App\Domain\Organization\Services\BranchContext::class)->id()) {
            $q->where('branch_id', $branchId);
        }

        if ($status !== '' && in_array($status, array_column(AppointmentStatus::cases(), 'value'), true)) {
            $q->where('status', $status);
        }

        $rows = $q->limit(500)->get();

        $byDate = [];
        foreach ($rows as $row) {
            $key = $row->scheduled_start?->toDateString() ?? '';
            if ($key === '') {
                continue;
            }
            $byDate[$key] = ($byDate[$key] ?? 0) + 1;
        }

        $summary = [
            'total' => $rows->count(),
            'requested' => $rows->where('status', AppointmentStatus::Requested)->count(),
            'confirmed' => $rows->where('status', AppointmentStatus::Confirmed)->count(),
            'checked_in' => $rows->where('status', AppointmentStatus::CheckedIn)->count(),
            'cancelled' => $rows->where('status', AppointmentStatus::Cancelled)->count(),
            'completed' => $rows->where('status', AppointmentStatus::Completed)->count(),
            'no_show' => $rows->where('status', AppointmentStatus::NoShow)->count(),
            'by_date' => $byDate,
        ];

        return ApiResponse::success([
            'from' => $from,
            'to' => $to,
            'status' => $status !== '' ? $status : null,
            'summary' => $summary,
            'appointments' => $rows->map(fn (Appointment $a) => $this->transform($a))->values(),
        ]);
    }

    public function store(Request $request, TenantContext $ctx): JsonResponse
    {
        /** @var StaffUser $user */
        $user = $request->user();
        $branchId = $this->requireBranchId($user);
        if ($branchId instanceof JsonResponse) {
            return $branchId;
        }

        $data = $request->validate([
            'customer_uuid' => ['required', 'uuid'],
            'vehicle_uuid' => ['required', 'uuid'],
            'service_uuid' => ['nullable', 'uuid'],
            'package_uuid' => ['nullable', 'uuid'],
            'scheduled_start' => ['required', 'date'],
            'scheduled_end' => ['nullable', 'date', 'after:scheduled_start'],
            'notes' => ['nullable', 'string'],
            'source' => ['nullable', 'string', 'max:30'],
        ]);

        $tenantId = (int) $ctx->id();
        $customer = Customer::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $data['customer_uuid'])->first();
        $vehicle = Vehicle::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $data['vehicle_uuid'])->first();

        if (! $customer || ! $vehicle) {
            return ApiResponse::error('Customer or vehicle not found.', 'NOT_FOUND', 404);
        }
        if ($vehicle->customer_id !== $customer->id) {
            return ApiResponse::error('Vehicle does not belong to customer.', 'VEHICLE_MISMATCH', 422);
        }

        $serviceId = null;
        if (! empty($data['service_uuid'])) {
            $serviceId = ServiceItem::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)->where('uuid', $data['service_uuid'])->value('id');
        }
        $packageId = null;
        if (! empty($data['package_uuid'])) {
            $packageId = ServicePackage::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)->where('uuid', $data['package_uuid'])->value('id');
        }

        $row = Appointment::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'customer_id' => $customer->id,
            'vehicle_id' => $vehicle->id,
            'service_id' => $serviceId,
            'service_package_id' => $packageId,
            'status' => AppointmentStatus::Requested,
            'scheduled_start' => $data['scheduled_start'],
            'scheduled_end' => $data['scheduled_end'] ?? null,
            'source' => $data['source'] ?? 'admin',
            'notes' => $data['notes'] ?? null,
        ]);

        return ApiResponse::success($this->transform($row->load(['customer', 'vehicle'])), status: 201);
    }

    public function show(string $uuid, TenantContext $ctx): JsonResponse
    {
        $row = $this->find($uuid, (int) $ctx->id());
        if (! $row) {
            return ApiResponse::error('Appointment not found.', 'NOT_FOUND', 404);
        }

        return ApiResponse::success($this->transform($row->load(['customer', 'vehicle', 'service', 'package'])));
    }

    public function update(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $row = $this->find($uuid, (int) $ctx->id());
        if (! $row) {
            return ApiResponse::error('Appointment not found.', 'NOT_FOUND', 404);
        }
        if (in_array($row->status, [AppointmentStatus::Cancelled, AppointmentStatus::Completed], true)) {
            return ApiResponse::error('Cannot update cancelled/completed appointment.', 'INVALID_STATUS', 422);
        }

        $data = $request->validate([
            'scheduled_start' => ['sometimes', 'date'],
            'scheduled_end' => ['nullable', 'date'],
            'notes' => ['nullable', 'string'],
        ]);
        $row->fill($data)->save();

        return ApiResponse::success($this->transform($row->fresh(['customer', 'vehicle'])));
    }

    public function confirm(string $uuid, TenantContext $ctx): JsonResponse
    {
        $row = $this->find($uuid, (int) $ctx->id());
        if (! $row) {
            return ApiResponse::error('Appointment not found.', 'NOT_FOUND', 404);
        }
        if ($row->status !== AppointmentStatus::Requested) {
            return ApiResponse::error('Only requested appointments can be confirmed.', 'INVALID_STATUS', 422);
        }
        $row->status = AppointmentStatus::Confirmed;
        $row->save();

        return ApiResponse::success($this->transform($row->fresh(['customer', 'vehicle'])));
    }

    public function cancel(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $row = $this->find($uuid, (int) $ctx->id());
        if (! $row) {
            return ApiResponse::error('Appointment not found.', 'NOT_FOUND', 404);
        }
        if (in_array($row->status, [AppointmentStatus::Cancelled, AppointmentStatus::Completed, AppointmentStatus::CheckedIn], true)) {
            return ApiResponse::error('Appointment cannot be cancelled.', 'INVALID_STATUS', 422);
        }
        $data = $request->validate(['cancel_reason' => ['nullable', 'string', 'max:255']]);
        $row->status = AppointmentStatus::Cancelled;
        $row->cancelled_at = now();
        $row->cancel_reason = $data['cancel_reason'] ?? null;
        $row->save();

        return ApiResponse::success($this->transform($row->fresh(['customer', 'vehicle'])));
    }

    public function checkIn(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $row = $this->find($uuid, (int) $ctx->id());
        if (! $row) {
            return ApiResponse::error('Appointment not found.', 'NOT_FOUND', 404);
        }
        if (! in_array($row->status, [AppointmentStatus::Requested, AppointmentStatus::Confirmed], true)) {
            return ApiResponse::error('Appointment cannot be checked in.', 'INVALID_STATUS', 422);
        }
        if ($row->work_order_id) {
            return ApiResponse::error('Work order already linked.', 'WO_EXISTS', 422);
        }

        $data = $request->validate([
            'odometer_in' => ['nullable', 'numeric'],
            'complaint' => ['nullable', 'string'],
        ]);

        $result = DB::transaction(function () use ($row, $data) {
            $woNumber = app(NumberSeriesService::class)->allocate($row->tenant_id, $row->branch_id, 'work_order');
            $wo = WorkOrder::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $row->tenant_id,
                'branch_id' => $row->branch_id,
                'wo_number' => $woNumber,
                'appointment_id' => $row->id,
                'customer_id' => $row->customer_id,
                'vehicle_id' => $row->vehicle_id,
                'status' => WorkOrderStatus::CheckedIn,
                'complaint' => $data['complaint'] ?? $row->notes,
                'odometer_in' => $data['odometer_in'] ?? null,
                'checked_in_at' => now(),
            ]);

            $row->status = AppointmentStatus::CheckedIn;
            $row->checked_in_at = now();
            $row->work_order_id = $wo->id;
            $row->save();

            $fresh = $row->fresh([
                'customer' => fn ($rel) => $rel->withoutGlobalScopes(),
                'vehicle' => fn ($rel) => $rel->withoutGlobalScopes(),
                'workOrder' => fn ($rel) => $rel->withoutGlobalScopes(),
            ]);

            return [$fresh, $wo];
        });

        return ApiResponse::success([
            'appointment' => $this->transform($result[0]),
            'work_order' => [
                'uuid' => $result[1]->uuid,
                'wo_number' => $result[1]->wo_number,
                'status' => $result[1]->status->value,
            ],
        ]);
    }

    protected function find(string $uuid, int $tenantId): ?Appointment
    {
        return Appointment::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $uuid)->first();
    }

    protected function transform(Appointment $a): array
    {
        $wo = $a->relationLoaded('workOrder') ? $a->workOrder : null;

        return [
            'uuid' => $a->uuid,
            'status' => $a->status->value,
            'scheduled_start' => $a->scheduled_start?->toIso8601String(),
            'scheduled_end' => $a->scheduled_end?->toIso8601String(),
            'checked_in_at' => $a->checked_in_at?->toIso8601String(),
            'cancelled_at' => $a->cancelled_at?->toIso8601String(),
            'cancel_reason' => $a->cancel_reason,
            'source' => $a->source,
            'notes' => $a->notes,
            'customer' => $a->relationLoaded('customer') && $a->customer ? [
                'uuid' => $a->customer->uuid,
                'display_name' => $a->customer->display_name,
                'phone' => $a->customer->phone ?? null,
            ] : null,
            'vehicle' => $a->relationLoaded('vehicle') && $a->vehicle ? [
                'uuid' => $a->vehicle->uuid,
                'plate_no' => $a->vehicle->plate_no,
                'make' => $a->vehicle->make ?? null,
                'model' => $a->vehicle->model ?? null,
            ] : null,
            'work_order_id' => $a->work_order_id,
            'work_order' => $wo ? [
                'uuid' => $wo->uuid,
                'wo_number' => $wo->wo_number,
                'status' => $wo->status instanceof \BackedEnum ? $wo->status->value : (string) $wo->status,
            ] : null,
        ];
    }
}
