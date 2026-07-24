<?php

namespace App\Http\Controllers\Api\V1\Staff\Purchasing;

use App\Domain\Identity\Models\StaffUser;
use App\Domain\Inventory\Models\Part;
use App\Domain\Inventory\Services\StockService;
use App\Domain\Organization\Services\BranchContext;
use App\Domain\Organization\Services\NumberSeriesService;
use App\Domain\Purchasing\Models\PurchaseOrder;
use App\Domain\Purchasing\Models\PurchaseOrderLine;
use App\Domain\Purchasing\Models\Supplier;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Api\V1\Staff\Concerns\ResolvesStaffBranch;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PurchaseOrderController extends Controller
{
    use ResolvesStaffBranch;

    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $branchId = app(BranchContext::class)->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $supplierUuid = is_string($request->query('supplier_uuid')) ? trim($request->query('supplier_uuid')) : '';

        $q = PurchaseOrder::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with(['supplier', 'lines.part'])
            ->orderByDesc('order_date')
            ->orderByDesc('id');

        if ($branchId) {
            $q->where('branch_id', $branchId);
        }

        if ($status !== '') {
            $q->where('status', $status);
        }

        if ($supplierUuid !== '') {
            $supplierId = Supplier::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)->where('uuid', $supplierUuid)->value('id');
            if ($supplierId) {
                $q->where('supplier_id', $supplierId);
            } else {
                $q->whereRaw('1 = 0');
            }
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $q->where(function ($query) use ($term) {
                $query->where('po_number', 'like', $term)
                    ->orWhere('notes', 'like', $term)
                    ->orWhereHas('supplier', function ($sq) use ($term) {
                        $sq->withoutGlobalScopes()->where('name', 'like', $term);
                    });
            });
        }

        $items = $q->paginate(min((int) $request->query('per_page', 10), 100));

        $base = PurchaseOrder::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        if ($branchId) {
            $base->where('branch_id', $branchId);
        }

        $summary = [
            'total' => (clone $base)->count(),
            'draft' => (clone $base)->where('status', 'draft')->count(),
            'submitted' => (clone $base)->where('status', 'submitted')->count(),
            'approved' => (clone $base)->where('status', 'approved')->count(),
            'ordered' => (clone $base)->where('status', 'ordered')->count(),
            'received' => (clone $base)->where('status', 'received')->count(),
            'cancelled' => (clone $base)->where('status', 'cancelled')->count(),
            'open_value' => round((float) (clone $base)->whereIn('status', ['draft', 'submitted', 'approved', 'ordered'])->sum('total'), 2),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (PurchaseOrder $po) => $this->transform($po))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'status' => $status !== '' ? $status : null,
                    'q' => $search !== '' ? $search : null,
                    'supplier_uuid' => $supplierUuid !== '' ? $supplierUuid : null,
                ],
            ]
        );
    }

    public function show(string $uuid, TenantContext $ctx): JsonResponse
    {
        $po = $this->findPo($uuid, (int) $ctx->id());
        if (! $po) {
            return ApiResponse::error('Purchase order not found.', 'NOT_FOUND', 404);
        }

        return ApiResponse::success($this->transform($po->load(['supplier', 'lines.part'])));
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
            'supplier_uuid' => ['nullable', 'uuid'],
            'order_date' => ['nullable', 'date'],
            'expected_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'tax_amount' => ['nullable', 'numeric', 'min:0'],
            'lines' => ['required', 'array', 'min:1'],
            'lines.*.part_uuid' => ['required', 'uuid'],
            'lines.*.qty_ordered' => ['required', 'numeric', 'min:0.001'],
            'lines.*.unit_cost' => ['required', 'numeric', 'min:0'],
            'lines.*.description' => ['nullable', 'string', 'max:255'],
        ]);

        $tenantId = (int) $ctx->id();
        $supplierId = null;
        if (! empty($data['supplier_uuid'])) {
            $supplierId = Supplier::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)->where('uuid', $data['supplier_uuid'])->value('id');
            if (! $supplierId) {
                return ApiResponse::error('Supplier not found.', 'SUPPLIER_NOT_FOUND', 404);
            }
        }

        try {
            $po = DB::transaction(function () use ($data, $tenantId, $branchId, $supplierId, $user) {
                $number = app(NumberSeriesService::class)->allocate($tenantId, $branchId, 'purchase_order');

                $po = PurchaseOrder::query()->withoutGlobalScopes()->create([
                    'uuid' => (string) Str::uuid(),
                    'tenant_id' => $tenantId,
                    'branch_id' => $branchId,
                    'supplier_id' => $supplierId,
                    'po_number' => $number,
                    'status' => 'draft',
                    'order_date' => $data['order_date'] ?? now()->toDateString(),
                    'expected_date' => $data['expected_date'] ?? null,
                    'tax_amount' => $data['tax_amount'] ?? 0,
                    'notes' => $data['notes'] ?? null,
                    'created_by' => $user->id,
                ]);

                $this->syncLines($po, $data['lines'], $tenantId);
                $po->recalculateTotals();

                return $po->fresh(['supplier', 'lines.part']);
            });
        } catch (\InvalidArgumentException $e) {
            return ApiResponse::error($e->getMessage(), 'VALIDATION_ERROR', 422);
        }

        return ApiResponse::success($this->transform($po), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $po = $this->findPo($uuid, (int) $ctx->id());
        if (! $po) {
            return ApiResponse::error('Purchase order not found.', 'NOT_FOUND', 404);
        }
        if (! in_array($po->status, ['draft', 'submitted'], true)) {
            return ApiResponse::error('Only draft or submitted orders can be edited.', 'PO_LOCKED', 422);
        }

        $data = $request->validate([
            'supplier_uuid' => ['nullable', 'uuid'],
            'order_date' => ['nullable', 'date'],
            'expected_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'tax_amount' => ['nullable', 'numeric', 'min:0'],
            'lines' => ['sometimes', 'array', 'min:1'],
            'lines.*.part_uuid' => ['required_with:lines', 'uuid'],
            'lines.*.qty_ordered' => ['required_with:lines', 'numeric', 'min:0.001'],
            'lines.*.unit_cost' => ['required_with:lines', 'numeric', 'min:0'],
            'lines.*.description' => ['nullable', 'string', 'max:255'],
        ]);

        $tenantId = (int) $ctx->id();

        try {
            DB::transaction(function () use ($po, $data, $tenantId) {
                if (array_key_exists('supplier_uuid', $data)) {
                    if ($data['supplier_uuid']) {
                        $supplierId = Supplier::query()->withoutGlobalScopes()
                            ->where('tenant_id', $tenantId)->where('uuid', $data['supplier_uuid'])->value('id');
                        if (! $supplierId) {
                            throw new \InvalidArgumentException('Supplier not found.');
                        }
                        $po->supplier_id = $supplierId;
                    } else {
                        $po->supplier_id = null;
                    }
                }
                if (array_key_exists('order_date', $data)) {
                    $po->order_date = $data['order_date'];
                }
                if (array_key_exists('expected_date', $data)) {
                    $po->expected_date = $data['expected_date'];
                }
                if (array_key_exists('notes', $data)) {
                    $po->notes = $data['notes'];
                }
                if (array_key_exists('tax_amount', $data)) {
                    $po->tax_amount = $data['tax_amount'];
                }
                $po->save();

                if (! empty($data['lines'])) {
                    $po->lines()->delete();
                    $this->syncLines($po, $data['lines'], $tenantId);
                }
                $po->recalculateTotals();
            });
        } catch (\InvalidArgumentException $e) {
            return ApiResponse::error($e->getMessage(), 'VALIDATION_ERROR', 422);
        }

        return ApiResponse::success($this->transform($po->fresh(['supplier', 'lines.part'])));
    }

    public function transition(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        /** @var StaffUser $user */
        $user = $request->user();
        $po = $this->findPo($uuid, (int) $ctx->id());
        if (! $po) {
            return ApiResponse::error('Purchase order not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'action' => ['required', 'string', 'in:submit,approve,order,receive,cancel'],
        ]);

        $action = $data['action'];
        $map = [
            'submit' => ['from' => ['draft'], 'to' => 'submitted', 'at' => 'submitted_at'],
            'approve' => ['from' => ['draft', 'submitted'], 'to' => 'approved', 'at' => 'approved_at'],
            'order' => ['from' => ['approved'], 'to' => 'ordered', 'at' => 'ordered_at'],
            'cancel' => ['from' => ['draft', 'submitted', 'approved', 'ordered'], 'to' => 'cancelled', 'at' => 'cancelled_at'],
            'receive' => ['from' => ['ordered', 'approved'], 'to' => 'received', 'at' => 'received_at'],
        ];

        $rule = $map[$action];
        if (! in_array($po->status, $rule['from'], true)) {
            return ApiResponse::error(
                "Cannot {$action} a purchase order in “{$po->status}” status.",
                'INVALID_TRANSITION',
                422
            );
        }

        if ($action === 'receive') {
            $branchId = $this->requireBranchId($user);
            if ($branchId instanceof JsonResponse) {
                return $branchId;
            }
            if ((int) $po->branch_id !== $branchId) {
                return ApiResponse::error('Purchase order belongs to another branch.', 'BRANCH_MISMATCH', 422);
            }

            try {
                DB::transaction(function () use ($po, $branchId, $user, $rule) {
                    $po->load(['lines.part']);
                    $stock = app(StockService::class);
                    foreach ($po->lines as $line) {
                        $remaining = (float) $line->qty_ordered - (float) $line->qty_received;
                        if ($remaining <= 0 || ! $line->part) {
                            continue;
                        }
                        $result = $stock->receive(
                            (int) $po->tenant_id,
                            $branchId,
                            $line->part,
                            $remaining,
                            (float) $line->unit_cost,
                            $user->id
                        );
                        if ($result instanceof JsonResponse) {
                            throw new \RuntimeException($result->getData(true)['error']['message'] ?? 'Stock receive failed');
                        }
                        $line->qty_received = $line->qty_ordered;
                        $line->save();
                    }
                    $po->status = $rule['to'];
                    $po->{$rule['at']} = now();
                    $po->save();
                });
            } catch (\RuntimeException $e) {
                return ApiResponse::error($e->getMessage(), 'RECEIVE_FAILED', 422);
            }
        } else {
            $po->status = $rule['to'];
            $po->{$rule['at']} = now();
            $po->save();
        }

        return ApiResponse::success($this->transform($po->fresh(['supplier', 'lines.part'])));
    }

    /**
     * @param  list<array{part_uuid: string, qty_ordered: mixed, unit_cost: mixed, description?: string|null}>  $lines
     */
    protected function syncLines(PurchaseOrder $po, array $lines, int $tenantId): void
    {
        foreach ($lines as $i => $line) {
            $part = Part::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)->where('uuid', $line['part_uuid'])->first();
            if (! $part) {
                throw new \InvalidArgumentException('Part not found: '.$line['part_uuid']);
            }
            $qty = (float) $line['qty_ordered'];
            $cost = (float) $line['unit_cost'];
            PurchaseOrderLine::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenantId,
                'purchase_order_id' => $po->id,
                'part_id' => $part->id,
                'description' => $line['description'] ?? $part->name,
                'qty_ordered' => $qty,
                'qty_received' => 0,
                'unit_cost' => $cost,
                'line_total' => round($qty * $cost, 2),
                'sort_order' => $i,
            ]);
        }
    }

    protected function findPo(string $uuid, int $tenantId): ?PurchaseOrder
    {
        return PurchaseOrder::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $uuid)->first();
    }

    protected function transform(PurchaseOrder $po): array
    {
        return [
            'uuid' => $po->uuid,
            'po_number' => $po->po_number,
            'status' => $po->status,
            'order_date' => optional($po->order_date)?->toDateString(),
            'expected_date' => optional($po->expected_date)?->toDateString(),
            'subtotal' => $po->subtotal,
            'tax_amount' => $po->tax_amount,
            'total' => $po->total,
            'notes' => $po->notes,
            'submitted_at' => optional($po->submitted_at)?->toIso8601String(),
            'approved_at' => optional($po->approved_at)?->toIso8601String(),
            'ordered_at' => optional($po->ordered_at)?->toIso8601String(),
            'received_at' => optional($po->received_at)?->toIso8601String(),
            'cancelled_at' => optional($po->cancelled_at)?->toIso8601String(),
            'supplier' => $po->supplier ? [
                'uuid' => $po->supplier->uuid,
                'name' => $po->supplier->name,
                'code' => $po->supplier->code,
            ] : null,
            'lines' => $po->relationLoaded('lines')
                ? $po->lines->map(fn (PurchaseOrderLine $l) => [
                    'uuid' => $l->uuid,
                    'part_uuid' => $l->part?->uuid,
                    'sku' => $l->part?->sku,
                    'name' => $l->part?->name,
                    'description' => $l->description,
                    'qty_ordered' => $l->qty_ordered,
                    'qty_received' => $l->qty_received,
                    'unit_cost' => $l->unit_cost,
                    'line_total' => $l->line_total,
                ])->values()->all()
                : null,
            'line_count' => $po->relationLoaded('lines') ? $po->lines->count() : null,
        ];
    }
}
