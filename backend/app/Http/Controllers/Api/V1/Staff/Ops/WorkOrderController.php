<?php

namespace App\Http\Controllers\Api\V1\Staff\Ops;

use App\Domain\Catalog\Models\ServiceItem;
use App\Domain\Catalog\Models\TaxRate;
use App\Domain\Crm\Models\Customer;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Inventory\Models\Part;
use App\Domain\Organization\Services\NumberSeriesService;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Domain\Vehicle\Models\Vehicle;
use App\Domain\WorkOrder\Enums\WorkOrderStatus;
use App\Domain\WorkOrder\Models\WorkOrder;
use App\Domain\WorkOrder\Models\WorkOrderLine;
use App\Domain\WorkOrder\Services\WorkOrderStateMachine;
use App\Http\Controllers\Api\V1\Staff\Concerns\ResolvesStaffBranch;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class WorkOrderController extends Controller
{
    use ResolvesStaffBranch;

    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $priority = is_string($request->query('priority')) ? trim($request->query('priority')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $from = is_string($request->query('from')) ? trim($request->query('from')) : '';
        $to = is_string($request->query('to')) ? trim($request->query('to')) : '';

        $q = WorkOrder::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with([
                'customer' => fn ($rel) => $rel->withoutGlobalScopes(),
                'vehicle' => fn ($rel) => $rel->withoutGlobalScopes(),
            ])
            ->orderByDesc('id');

        if ($branchId = app(\App\Domain\Organization\Services\BranchContext::class)->id()) {
            $q->where('branch_id', $branchId);
        }

        if ($status !== '' && in_array($status, array_column(WorkOrderStatus::cases(), 'value'), true)) {
            $q->where('status', $status);
        }

        if ($priority !== '' && in_array($priority, ['low', 'normal', 'high', 'urgent'], true)) {
            $q->where('priority', $priority);
        }

        if ($from !== '') {
            $q->whereDate('created_at', '>=', $from);
        }
        if ($to !== '') {
            $q->whereDate('created_at', '<=', $to);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $q->where(function ($query) use ($term) {
                $query->where('wo_number', 'like', $term)
                    ->orWhere('complaint', 'like', $term)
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

        $closed = [
            WorkOrderStatus::Delivered->value,
            WorkOrderStatus::Closed->value,
            WorkOrderStatus::Cancelled->value,
            WorkOrderStatus::Void->value,
        ];

        if ($request->boolean('open')) {
            $q->whereNotIn('status', $closed);
        }

        if ($request->boolean('overdue')) {
            $q->whereNotNull('promised_at')
                ->where('promised_at', '<', now())
                ->whereNotIn('status', $closed);
        }

        if ($request->boolean('in_progress')) {
            $q->whereIn('status', [
                WorkOrderStatus::InProgress->value,
                WorkOrderStatus::PartsPending->value,
                WorkOrderStatus::OnHold->value,
            ]);
        }

        if ($request->boolean('awaiting_approval')) {
            $q->whereIn('status', [
                WorkOrderStatus::EstimatePending->value,
                WorkOrderStatus::AwaitingApproval->value,
            ]);
        }

        $items = $q->paginate(min((int) $request->query('per_page', 10), 100));

        $base = WorkOrder::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        if ($branchId = app(\App\Domain\Organization\Services\BranchContext::class)->id()) {
            $base->where('branch_id', $branchId);
        }

        $summary = [
            'total' => (clone $base)->count(),
            'open' => (clone $base)->whereNotIn('status', $closed)->count(),
            'in_progress' => (clone $base)->whereIn('status', [
                WorkOrderStatus::InProgress->value,
                WorkOrderStatus::PartsPending->value,
                WorkOrderStatus::OnHold->value,
            ])->count(),
            'ready' => (clone $base)->where('status', WorkOrderStatus::Ready->value)->count(),
            'awaiting_approval' => (clone $base)->whereIn('status', [
                WorkOrderStatus::EstimatePending->value,
                WorkOrderStatus::AwaitingApproval->value,
            ])->count(),
            'overdue' => (clone $base)
                ->whereNotNull('promised_at')
                ->where('promised_at', '<', now())
                ->whereNotIn('status', $closed)
                ->count(),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (WorkOrder $w) => $this->transform($w))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'status' => $status !== '' ? $status : null,
                    'priority' => $priority !== '' ? $priority : null,
                    'from' => $from !== '' ? $from : null,
                    'to' => $to !== '' ? $to : null,
                    'q' => $search !== '' ? $search : null,
                ],
            ]
        );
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
            'complaint' => ['nullable', 'string'],
            'priority' => ['nullable', 'string', 'max:20'],
            'odometer_in' => ['nullable', 'numeric'],
            'promised_at' => ['nullable', 'date'],
        ]);

        $tenantId = (int) $ctx->id();
        $customer = Customer::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $data['customer_uuid'])->first();
        $vehicle = Vehicle::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $data['vehicle_uuid'])->first();

        if (! $customer || ! $vehicle) {
            return ApiResponse::error('Customer or vehicle not found.', 'NOT_FOUND', 404);
        }

        $woNumber = app(NumberSeriesService::class)->allocate($tenantId, $branchId, 'work_order');
        $wo = WorkOrder::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'wo_number' => $woNumber,
            'customer_id' => $customer->id,
            'vehicle_id' => $vehicle->id,
            'status' => WorkOrderStatus::Draft,
            'priority' => $data['priority'] ?? 'normal',
            'complaint' => $data['complaint'] ?? null,
            'odometer_in' => $data['odometer_in'] ?? null,
            'promised_at' => $data['promised_at'] ?? null,
            'advisor_staff_user_id' => $user->id,
        ]);

        return ApiResponse::success($this->transform($wo->load(['customer', 'vehicle'])), status: 201);
    }

    public function show(string $uuid, TenantContext $ctx): JsonResponse
    {
        $wo = $this->find($uuid, (int) $ctx->id());
        if (! $wo) {
            return ApiResponse::error('Work order not found.', 'NOT_FOUND', 404);
        }

        return ApiResponse::success($this->transform($wo->load(['customer', 'vehicle', 'lines', 'statusHistory'])));
    }

    public function update(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $wo = $this->find($uuid, (int) $ctx->id());
        if (! $wo) {
            return ApiResponse::error('Work order not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'complaint' => ['nullable', 'string'],
            'advisor_notes' => ['nullable', 'string'],
            'customer_notes' => ['nullable', 'string'],
            'priority' => ['nullable', 'string', 'max:20'],
            'odometer_in' => ['nullable', 'numeric'],
            'promised_at' => ['nullable', 'date'],
        ]);
        $wo->fill($data)->save();

        return ApiResponse::success($this->transform($wo->fresh(['customer', 'vehicle', 'lines'])));
    }

    public function transition(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $wo = $this->find($uuid, (int) $ctx->id());
        if (! $wo) {
            return ApiResponse::error('Work order not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'to_status' => ['required', 'string'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        /** @var StaffUser $user */
        $user = $request->user();
        $result = app(WorkOrderStateMachine::class)->transition($wo, $data['to_status'], $user, $data['note'] ?? null);
        if ($result instanceof JsonResponse) {
            return $result;
        }

        return ApiResponse::success($this->transform($result));
    }

    public function syncLines(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $wo = $this->find($uuid, (int) $ctx->id());
        if (! $wo) {
            return ApiResponse::error('Work order not found.', 'NOT_FOUND', 404);
        }

        $locked = [WorkOrderStatus::Invoiced, WorkOrderStatus::PartiallyPaid, WorkOrderStatus::Paid, WorkOrderStatus::Closed, WorkOrderStatus::Cancelled, WorkOrderStatus::Void];
        if (in_array($wo->status, $locked, true)) {
            return ApiResponse::error('Lines cannot be changed in current status.', 'WO_LOCKED', 422);
        }

        $data = $request->validate([
            'lines' => ['required', 'array'],
            'lines.*.line_type' => ['required', 'in:service,part,labor,other'],
            'lines.*.description' => ['required', 'string', 'max:255'],
            'lines.*.qty' => ['required', 'numeric', 'min:0.001'],
            'lines.*.unit_price' => ['required', 'numeric', 'min:0'],
            'lines.*.tax_amount' => ['nullable', 'numeric', 'min:0'],
            'lines.*.service_uuid' => ['nullable', 'uuid'],
            'lines.*.part_uuid' => ['nullable', 'uuid'],
            'lines.*.tax_rate_uuid' => ['nullable', 'uuid'],
            'lines.*.is_billable' => ['boolean'],
        ]);

        $tenantId = (int) $ctx->id();

        DB::transaction(function () use ($wo, $data, $tenantId) {
            $wo->lines()->delete();
            foreach ($data['lines'] as $i => $line) {
                $serviceId = null;
                $partId = null;
                $taxRateId = null;
                if (! empty($line['service_uuid'])) {
                    $serviceId = ServiceItem::query()->withoutGlobalScopes()
                        ->where('tenant_id', $tenantId)->where('uuid', $line['service_uuid'])->value('id');
                }
                if (! empty($line['part_uuid'])) {
                    $partId = Part::query()->withoutGlobalScopes()
                        ->where('tenant_id', $tenantId)->where('uuid', $line['part_uuid'])->value('id');
                }
                if (! empty($line['tax_rate_uuid'])) {
                    $taxRateId = TaxRate::query()->withoutGlobalScopes()
                        ->where('tenant_id', $tenantId)->where('uuid', $line['tax_rate_uuid'])->value('id');
                }
                $tax = (float) ($line['tax_amount'] ?? 0);
                $lineTotal = ((float) $line['qty'] * (float) $line['unit_price']) + $tax;

                WorkOrderLine::query()->create([
                    'uuid' => (string) Str::uuid(),
                    'tenant_id' => $tenantId,
                    'work_order_id' => $wo->id,
                    'line_type' => $line['line_type'],
                    'service_id' => $serviceId,
                    'part_id' => $partId,
                    'description' => $line['description'],
                    'qty' => $line['qty'],
                    'unit_price' => $line['unit_price'],
                    'tax_rate_id' => $taxRateId,
                    'tax_amount' => $tax,
                    'line_total' => $lineTotal,
                    'is_billable' => $line['is_billable'] ?? true,
                    'sort_order' => $i,
                ]);
            }
        });

        return ApiResponse::success($this->transform($wo->fresh(['customer', 'vehicle', 'lines'])));
    }

    protected function find(string $uuid, int $tenantId): ?WorkOrder
    {
        return WorkOrder::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $uuid)->first();
    }

    protected function transform(WorkOrder $w): array
    {
        return [
            'uuid' => $w->uuid,
            'wo_number' => $w->wo_number,
            'status' => $w->status->value,
            'priority' => $w->priority,
            'complaint' => $w->complaint,
            'advisor_notes' => $w->advisor_notes,
            'customer_notes' => $w->customer_notes,
            'odometer_in' => $w->odometer_in,
            'promised_at' => $w->promised_at?->toIso8601String(),
            'checked_in_at' => $w->checked_in_at?->toIso8601String(),
            'ready_at' => $w->ready_at?->toIso8601String(),
            'created_at' => $w->created_at?->toIso8601String(),
            'payment_status' => $w->payment_status,
            'is_overdue' => $w->promised_at
                && $w->promised_at->isPast()
                && ! in_array($w->status, [
                    WorkOrderStatus::Delivered,
                    WorkOrderStatus::Closed,
                    WorkOrderStatus::Cancelled,
                    WorkOrderStatus::Void,
                ], true),
            'customer' => $w->relationLoaded('customer') && $w->customer ? [
                'uuid' => $w->customer->uuid,
                'display_name' => $w->customer->display_name,
                'phone' => $w->customer->phone ?? null,
            ] : null,
            'vehicle' => $w->relationLoaded('vehicle') && $w->vehicle ? [
                'uuid' => $w->vehicle->uuid,
                'plate_no' => $w->vehicle->plate_no,
                'make' => $w->vehicle->make ?? null,
                'model' => $w->vehicle->model ?? null,
            ] : null,
            'lines' => $w->relationLoaded('lines')
                ? $w->lines->map(fn (WorkOrderLine $l) => [
                    'uuid' => $l->uuid,
                    'line_type' => $l->line_type,
                    'description' => $l->description,
                    'qty' => $l->qty,
                    'unit_price' => $l->unit_price,
                    'tax_amount' => $l->tax_amount,
                    'line_total' => $l->line_total,
                    'is_billable' => $l->is_billable,
                ])->values()
                : null,
        ];
    }
}
