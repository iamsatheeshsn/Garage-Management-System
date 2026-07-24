<?php

namespace App\Http\Controllers\Api\V1\Staff\Billing;

use App\Domain\Billing\Models\Estimate;
use App\Domain\Billing\Models\EstimateLine;
use App\Domain\Crm\Models\Customer;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Organization\Models\Branch;
use App\Domain\Organization\Services\BranchContext;
use App\Domain\Organization\Services\NumberSeriesService;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Domain\Vehicle\Models\Vehicle;
use App\Domain\WorkOrder\Models\WorkOrder;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class EstimateController extends Controller
{
    private const STATUSES = ['draft', 'sent', 'approved', 'rejected', 'expired', 'converted'];

    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $branchUuid = is_string($request->query('branch_uuid')) ? trim($request->query('branch_uuid')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $dateFrom = is_string($request->query('date_from')) ? trim($request->query('date_from')) : '';
        $dateTo = is_string($request->query('date_to')) ? trim($request->query('date_to')) : '';

        $query = Estimate::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with([
                'customer' => fn ($q) => $q->withoutGlobalScopes(),
                'vehicle' => fn ($q) => $q->withoutGlobalScopes(),
                'branch' => fn ($q) => $q->withoutGlobalScopes(),
                'workOrder' => fn ($q) => $q->withoutGlobalScopes(),
            ])
            ->orderByDesc('id');

        if ($branchId = app(BranchContext::class)->id()) {
            $query->where('branch_id', $branchId);
        } elseif ($branchUuid !== '') {
            $branch = $this->findBranch($branchUuid, $tenantId);
            if ($branch) {
                $query->where('branch_id', $branch->id);
            } else {
                $query->whereRaw('1 = 0');
            }
        }

        if ($status !== '' && in_array($status, self::STATUSES, true)) {
            $query->where('status', $status);
        }

        if ($dateFrom !== '') {
            $query->whereDate('estimate_date', '>=', $dateFrom);
        }
        if ($dateTo !== '') {
            $query->whereDate('estimate_date', '<=', $dateTo);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($term, $tenantId) {
                $q->where('estimate_number', 'like', $term)
                    ->orWhere('notes', 'like', $term)
                    ->orWhereHas('customer', function ($cq) use ($term, $tenantId) {
                        $cq->withoutGlobalScopes()
                            ->where('tenant_id', $tenantId)
                            ->where(function ($inner) use ($term) {
                                $inner->where('display_name', 'like', $term)
                                    ->orWhere('phone', 'like', $term)
                                    ->orWhere('email', 'like', $term);
                            });
                    })
                    ->orWhereHas('vehicle', function ($vq) use ($term, $tenantId) {
                        $vq->withoutGlobalScopes()
                            ->where('tenant_id', $tenantId)
                            ->where(function ($inner) use ($term) {
                                $inner->where('plate_no', 'like', $term)
                                    ->orWhere('make', 'like', $term)
                                    ->orWhere('model', 'like', $term);
                            });
                    });
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $base = Estimate::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        if ($branchId = app(BranchContext::class)->id()) {
            $base->where('branch_id', $branchId);
        }

        $summary = [
            'total' => (clone $base)->count(),
            'draft' => (clone $base)->where('status', 'draft')->count(),
            'sent' => (clone $base)->where('status', 'sent')->count(),
            'approved' => (clone $base)->where('status', 'approved')->count(),
            'rejected' => (clone $base)->where('status', 'rejected')->count(),
            'open_value' => (float) (clone $base)->whereIn('status', ['draft', 'sent'])->sum('total'),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (Estimate $e) => $this->transform($e))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'status' => $status !== '' ? $status : null,
                    'branch_uuid' => $branchUuid !== '' ? $branchUuid : null,
                    'q' => $search !== '' ? $search : null,
                    'date_from' => $dateFrom !== '' ? $dateFrom : null,
                    'date_to' => $dateTo !== '' ? $dateTo : null,
                ],
            ]
        );
    }

    public function show(string $uuid, TenantContext $ctx): JsonResponse
    {
        $estimate = $this->findEstimate($uuid, (int) $ctx->id(), true);
        if (! $estimate) {
            return ApiResponse::error('Estimate not found.', 'NOT_FOUND', 404);
        }

        return ApiResponse::success($this->transform($estimate, true));
    }

    public function store(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $data = $request->validate([
            'branch_uuid' => ['required', 'uuid'],
            'customer_uuid' => ['required', 'uuid'],
            'vehicle_uuid' => ['nullable', 'uuid'],
            'work_order_uuid' => ['nullable', 'uuid'],
            'estimate_date' => ['nullable', 'date'],
            'valid_until' => ['nullable', 'date', 'after_or_equal:estimate_date'],
            'discount_amount' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'customer_notes' => ['nullable', 'string', 'max:5000'],
            'lines' => ['required', 'array', 'min:1'],
            'lines.*.line_type' => ['nullable', 'string', 'max:20'],
            'lines.*.description' => ['required', 'string', 'max:255'],
            'lines.*.qty' => ['required', 'numeric', 'min:0.001'],
            'lines.*.unit_price' => ['required', 'numeric', 'min:0'],
            'lines.*.tax_amount' => ['nullable', 'numeric', 'min:0'],
        ]);

        $branch = $this->findBranch($data['branch_uuid'], $tenantId);
        $customer = Customer::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $data['customer_uuid'])->first();
        if (! $branch || ! $customer) {
            return ApiResponse::error('Branch or customer not found.', 'NOT_FOUND', 404);
        }

        $vehicleId = null;
        if (! empty($data['vehicle_uuid'])) {
            $vehicle = Vehicle::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)->where('uuid', $data['vehicle_uuid'])->first();
            if (! $vehicle) {
                return ApiResponse::error('Vehicle not found.', 'NOT_FOUND', 404);
            }
            $vehicleId = $vehicle->id;
        }

        $workOrderId = null;
        if (! empty($data['work_order_uuid'])) {
            $wo = WorkOrder::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)->where('uuid', $data['work_order_uuid'])->first();
            if (! $wo) {
                return ApiResponse::error('Work order not found.', 'NOT_FOUND', 404);
            }
            $workOrderId = $wo->id;
            if ($vehicleId === null) {
                $vehicleId = $wo->vehicle_id;
            }
        }

        /** @var StaffUser|null $actor */
        $actor = $request->user();

        $estimate = DB::transaction(function () use ($data, $tenantId, $branch, $customer, $vehicleId, $workOrderId, $actor) {
            $totals = $this->computeTotals($data['lines'], (float) ($data['discount_amount'] ?? 0));
            $number = app(NumberSeriesService::class)->allocate($tenantId, $branch->id, 'estimate');

            $estimate = Estimate::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenantId,
                'branch_id' => $branch->id,
                'customer_id' => $customer->id,
                'vehicle_id' => $vehicleId,
                'work_order_id' => $workOrderId,
                'estimate_number' => $number,
                'status' => 'draft',
                'estimate_date' => $data['estimate_date'] ?? now()->toDateString(),
                'valid_until' => $data['valid_until'] ?? now()->addDays(14)->toDateString(),
                'subtotal' => $totals['subtotal'],
                'discount_amount' => $totals['discount_amount'],
                'tax_amount' => $totals['tax_amount'],
                'total' => $totals['total'],
                'notes' => $data['notes'] ?? null,
                'customer_notes' => $data['customer_notes'] ?? null,
                'created_by_staff_user_id' => $actor?->id,
            ]);

            $this->syncLines($estimate, $data['lines']);

            return $estimate->load([
                'lines',
                'customer' => fn ($q) => $q->withoutGlobalScopes(),
                'vehicle' => fn ($q) => $q->withoutGlobalScopes(),
                'branch' => fn ($q) => $q->withoutGlobalScopes(),
                'workOrder' => fn ($q) => $q->withoutGlobalScopes(),
            ]);
        });

        return ApiResponse::success($this->transform($estimate, true), status: 201);
    }

    public function createFromWorkOrder(string $uuid, TenantContext $ctx, Request $request): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $wo = WorkOrder::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->with('lines')
            ->first();

        if (! $wo) {
            return ApiResponse::error('Work order not found.', 'NOT_FOUND', 404);
        }

        $lines = $wo->lines()->where('is_billable', true)->orderBy('sort_order')->get();
        if ($lines->isEmpty()) {
            return ApiResponse::error('No billable lines on work order.', 'NO_BILLABLE_LINES', 422);
        }

        /** @var StaffUser|null $actor */
        $actor = $request->user();

        $estimate = DB::transaction(function () use ($wo, $lines, $actor) {
            $mapped = $lines->map(fn ($l) => [
                'line_type' => $l->line_type,
                'description' => $l->description,
                'qty' => (float) $l->qty,
                'unit_price' => (float) $l->unit_price,
                'tax_amount' => (float) $l->tax_amount,
                'work_order_line_id' => $l->id,
            ])->all();

            $totals = $this->computeTotals($mapped, 0);
            $number = app(NumberSeriesService::class)->allocate($wo->tenant_id, $wo->branch_id, 'estimate');

            $estimate = Estimate::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $wo->tenant_id,
                'branch_id' => $wo->branch_id,
                'customer_id' => $wo->customer_id,
                'vehicle_id' => $wo->vehicle_id,
                'work_order_id' => $wo->id,
                'estimate_number' => $number,
                'status' => 'draft',
                'estimate_date' => now()->toDateString(),
                'valid_until' => now()->addDays(14)->toDateString(),
                'subtotal' => $totals['subtotal'],
                'discount_amount' => 0,
                'tax_amount' => $totals['tax_amount'],
                'total' => $totals['total'],
                'created_by_staff_user_id' => $actor?->id,
            ]);

            foreach ($mapped as $i => $line) {
                EstimateLine::query()->create([
                    'tenant_id' => $wo->tenant_id,
                    'estimate_id' => $estimate->id,
                    'work_order_line_id' => $line['work_order_line_id'] ?? null,
                    'line_type' => $line['line_type'] ?: 'service',
                    'description' => $line['description'],
                    'qty' => $line['qty'],
                    'unit_price' => $line['unit_price'],
                    'tax_amount' => $line['tax_amount'] ?? 0,
                    'line_total' => round(($line['qty'] * $line['unit_price']) + (float) ($line['tax_amount'] ?? 0), 2),
                    'sort_order' => $i,
                ]);
            }

            return $estimate->load([
                'lines',
                'customer' => fn ($q) => $q->withoutGlobalScopes(),
                'vehicle' => fn ($q) => $q->withoutGlobalScopes(),
                'branch' => fn ($q) => $q->withoutGlobalScopes(),
                'workOrder' => fn ($q) => $q->withoutGlobalScopes(),
            ]);
        });

        return ApiResponse::success($this->transform($estimate, true), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $estimate = $this->findEstimate($uuid, $tenantId, true);
        if (! $estimate) {
            return ApiResponse::error('Estimate not found.', 'NOT_FOUND', 404);
        }

        if (! in_array($estimate->status, ['draft', 'sent', 'rejected'], true)) {
            return ApiResponse::error('Only draft, sent, or rejected estimates can be edited.', 'NOT_EDITABLE', 422);
        }

        $data = $request->validate([
            'estimate_date' => ['sometimes', 'date'],
            'valid_until' => ['nullable', 'date'],
            'discount_amount' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'customer_notes' => ['nullable', 'string', 'max:5000'],
            'vehicle_uuid' => ['nullable', 'uuid'],
            'lines' => ['sometimes', 'array', 'min:1'],
            'lines.*.line_type' => ['nullable', 'string', 'max:20'],
            'lines.*.description' => ['required_with:lines', 'string', 'max:255'],
            'lines.*.qty' => ['required_with:lines', 'numeric', 'min:0.001'],
            'lines.*.unit_price' => ['required_with:lines', 'numeric', 'min:0'],
            'lines.*.tax_amount' => ['nullable', 'numeric', 'min:0'],
        ]);

        if (array_key_exists('vehicle_uuid', $data)) {
            if ($data['vehicle_uuid']) {
                $vehicle = Vehicle::query()->withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)->where('uuid', $data['vehicle_uuid'])->first();
                if (! $vehicle) {
                    return ApiResponse::error('Vehicle not found.', 'NOT_FOUND', 404);
                }
                $estimate->vehicle_id = $vehicle->id;
            } else {
                $estimate->vehicle_id = null;
            }
        }

        if (isset($data['estimate_date'])) {
            $estimate->estimate_date = $data['estimate_date'];
        }
        if (array_key_exists('valid_until', $data)) {
            $estimate->valid_until = $data['valid_until'];
        }
        if (array_key_exists('notes', $data)) {
            $estimate->notes = $data['notes'];
        }
        if (array_key_exists('customer_notes', $data)) {
            $estimate->customer_notes = $data['customer_notes'];
        }

        if (isset($data['lines'])) {
            $totals = $this->computeTotals($data['lines'], (float) ($data['discount_amount'] ?? $estimate->discount_amount));
            $estimate->subtotal = $totals['subtotal'];
            $estimate->discount_amount = $totals['discount_amount'];
            $estimate->tax_amount = $totals['tax_amount'];
            $estimate->total = $totals['total'];
            $this->syncLines($estimate, $data['lines']);
        } elseif (array_key_exists('discount_amount', $data)) {
            $discount = (float) $data['discount_amount'];
            $estimate->discount_amount = $discount;
            $gross = (float) $estimate->subtotal + (float) $estimate->tax_amount;
            $estimate->total = max(0, round($gross - $discount, 2));
        }

        if ($estimate->status === 'rejected') {
            $estimate->status = 'draft';
            $estimate->rejected_at = null;
        }

        $estimate->save();
        $estimate->load([
            'lines',
            'customer' => fn ($q) => $q->withoutGlobalScopes(),
            'vehicle' => fn ($q) => $q->withoutGlobalScopes(),
            'branch' => fn ($q) => $q->withoutGlobalScopes(),
            'workOrder' => fn ($q) => $q->withoutGlobalScopes(),
        ]);

        return ApiResponse::success($this->transform($estimate, true));
    }

    public function send(string $uuid, TenantContext $ctx): JsonResponse
    {
        $estimate = $this->findEstimate($uuid, (int) $ctx->id(), true);
        if (! $estimate) {
            return ApiResponse::error('Estimate not found.', 'NOT_FOUND', 404);
        }
        if (! in_array($estimate->status, ['draft', 'rejected'], true)) {
            return ApiResponse::error('Only draft or rejected estimates can be sent.', 'INVALID_STATUS', 422);
        }

        $estimate->status = 'sent';
        $estimate->sent_at = now();
        $estimate->rejected_at = null;
        $estimate->save();

        return ApiResponse::success($this->transform($estimate, true));
    }

    public function approve(string $uuid, TenantContext $ctx): JsonResponse
    {
        $estimate = $this->findEstimate($uuid, (int) $ctx->id(), true);
        if (! $estimate) {
            return ApiResponse::error('Estimate not found.', 'NOT_FOUND', 404);
        }
        if (! in_array($estimate->status, ['draft', 'sent'], true)) {
            return ApiResponse::error('Only draft or sent estimates can be approved.', 'INVALID_STATUS', 422);
        }

        $estimate->status = 'approved';
        $estimate->approved_at = now();
        $estimate->rejected_at = null;
        $estimate->save();

        return ApiResponse::success($this->transform($estimate, true));
    }

    public function reject(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $estimate = $this->findEstimate($uuid, (int) $ctx->id(), true);
        if (! $estimate) {
            return ApiResponse::error('Estimate not found.', 'NOT_FOUND', 404);
        }
        if (! in_array($estimate->status, ['draft', 'sent'], true)) {
            return ApiResponse::error('Only draft or sent estimates can be rejected.', 'INVALID_STATUS', 422);
        }

        $data = $request->validate([
            'notes' => ['nullable', 'string', 'max:5000'],
        ]);

        if (! empty($data['notes'])) {
            $estimate->notes = trim(($estimate->notes ? $estimate->notes."\n" : '').'Rejection: '.$data['notes']);
        }

        $estimate->status = 'rejected';
        $estimate->rejected_at = now();
        $estimate->save();

        return ApiResponse::success($this->transform($estimate, true));
    }

    public function destroy(string $uuid, TenantContext $ctx): JsonResponse
    {
        $estimate = $this->findEstimate($uuid, (int) $ctx->id());
        if (! $estimate) {
            return ApiResponse::error('Estimate not found.', 'NOT_FOUND', 404);
        }
        if ($estimate->status !== 'draft') {
            return ApiResponse::error('Only draft estimates can be deleted.', 'NOT_DELETABLE', 422);
        }

        $estimate->delete();

        return ApiResponse::success(['deleted' => true]);
    }

    /**
     * @param  array<int, array<string, mixed>>  $lines
     * @return array{subtotal: float, tax_amount: float, discount_amount: float, total: float}
     */
    protected function computeTotals(array $lines, float $discount): array
    {
        $subtotal = 0.0;
        $tax = 0.0;
        foreach ($lines as $line) {
            $qty = (float) ($line['qty'] ?? 0);
            $price = (float) ($line['unit_price'] ?? 0);
            $lineTax = (float) ($line['tax_amount'] ?? 0);
            $subtotal += $qty * $price;
            $tax += $lineTax;
        }
        $subtotal = round($subtotal, 2);
        $tax = round($tax, 2);
        $discount = round(max(0, $discount), 2);
        $total = max(0, round($subtotal + $tax - $discount, 2));

        return [
            'subtotal' => $subtotal,
            'tax_amount' => $tax,
            'discount_amount' => $discount,
            'total' => $total,
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $lines
     */
    protected function syncLines(Estimate $estimate, array $lines): void
    {
        EstimateLine::query()->where('estimate_id', $estimate->id)->delete();
        foreach ($lines as $i => $line) {
            $qty = (float) $line['qty'];
            $price = (float) $line['unit_price'];
            $tax = (float) ($line['tax_amount'] ?? 0);
            EstimateLine::query()->create([
                'tenant_id' => $estimate->tenant_id,
                'estimate_id' => $estimate->id,
                'work_order_line_id' => $line['work_order_line_id'] ?? null,
                'line_type' => $line['line_type'] ?? 'service',
                'description' => $line['description'],
                'qty' => $qty,
                'unit_price' => $price,
                'tax_amount' => $tax,
                'line_total' => round(($qty * $price) + $tax, 2),
                'sort_order' => $i,
            ]);
        }
    }

    protected function findEstimate(string $uuid, int $tenantId, bool $withLines = false): ?Estimate
    {
        $q = Estimate::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->with([
                'customer' => fn ($q) => $q->withoutGlobalScopes(),
                'vehicle' => fn ($q) => $q->withoutGlobalScopes(),
                'branch' => fn ($q) => $q->withoutGlobalScopes(),
                'workOrder' => fn ($q) => $q->withoutGlobalScopes(),
            ]);

        if ($withLines) {
            $q->with('lines');
        }

        return $q->first();
    }

    protected function findBranch(string $uuid, int $tenantId): ?Branch
    {
        return Branch::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->first();
    }

    protected function transform(Estimate $e, bool $withLines = false): array
    {
        $payload = [
            'uuid' => $e->uuid,
            'estimate_number' => $e->estimate_number,
            'status' => $e->status,
            'estimate_date' => $e->estimate_date?->toDateString(),
            'valid_until' => $e->valid_until?->toDateString(),
            'subtotal' => $e->subtotal,
            'discount_amount' => $e->discount_amount,
            'tax_amount' => $e->tax_amount,
            'total' => $e->total,
            'notes' => $e->notes,
            'customer_notes' => $e->customer_notes,
            'sent_at' => $e->sent_at?->toIso8601String(),
            'approved_at' => $e->approved_at?->toIso8601String(),
            'rejected_at' => $e->rejected_at?->toIso8601String(),
            'branch' => $e->branch ? [
                'uuid' => $e->branch->uuid,
                'code' => $e->branch->code,
                'name' => $e->branch->name,
            ] : null,
            'customer' => $e->customer ? [
                'uuid' => $e->customer->uuid,
                'display_name' => $e->customer->display_name,
                'phone' => $e->customer->phone,
                'email' => $e->customer->email,
            ] : null,
            'vehicle' => $e->vehicle ? [
                'uuid' => $e->vehicle->uuid,
                'plate_no' => $e->vehicle->plate_no,
                'make' => $e->vehicle->make,
                'model' => $e->vehicle->model,
            ] : null,
            'work_order' => $e->workOrder ? [
                'uuid' => $e->workOrder->uuid,
                'wo_number' => $e->workOrder->wo_number,
                'status' => $e->workOrder->status?->value ?? $e->workOrder->status,
            ] : null,
        ];

        if ($withLines || $e->relationLoaded('lines')) {
            $payload['lines'] = $e->lines->map(fn ($l) => [
                'line_type' => $l->line_type,
                'description' => $l->description,
                'qty' => $l->qty,
                'unit_price' => $l->unit_price,
                'tax_amount' => $l->tax_amount,
                'line_total' => $l->line_total,
            ])->values();
        }

        return $payload;
    }
}
