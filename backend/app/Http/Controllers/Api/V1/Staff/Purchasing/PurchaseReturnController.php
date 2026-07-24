<?php

namespace App\Http\Controllers\Api\V1\Staff\Purchasing;

use App\Domain\Identity\Models\StaffUser;
use App\Domain\Inventory\Models\Part;
use App\Domain\Inventory\Services\StockService;
use App\Domain\Organization\Services\BranchContext;
use App\Domain\Organization\Services\NumberSeriesService;
use App\Domain\Purchasing\Models\PurchaseOrder;
use App\Domain\Purchasing\Models\PurchaseReturn;
use App\Domain\Purchasing\Models\PurchaseReturnLine;
use App\Domain\Purchasing\Models\Supplier;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Api\V1\Staff\Concerns\ResolvesStaffBranch;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PurchaseReturnController extends Controller
{
    use ResolvesStaffBranch;

    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $branchId = app(BranchContext::class)->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $supplierUuid = is_string($request->query('supplier_uuid')) ? trim($request->query('supplier_uuid')) : '';
        $reason = is_string($request->query('reason')) ? trim($request->query('reason')) : '';

        $q = PurchaseReturn::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with(['supplier', 'purchaseOrder', 'lines.part'])
            ->orderByDesc('return_date')
            ->orderByDesc('id');

        if ($branchId) {
            $q->where('branch_id', $branchId);
        }
        if ($status !== '') {
            $q->where('status', $status);
        }
        if ($reason !== '') {
            $q->where('reason_code', $reason);
        }
        if ($supplierUuid !== '') {
            $supplierId = Supplier::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)->where('uuid', $supplierUuid)->value('id');
            $q->where('supplier_id', $supplierId ?: -1);
        }
        if ($search !== '') {
            $term = '%'.$search.'%';
            $q->where(function ($query) use ($term) {
                $query->where('return_number', 'like', $term)
                    ->orWhere('notes', 'like', $term)
                    ->orWhere('reason_code', 'like', $term)
                    ->orWhereHas('supplier', function ($sq) use ($term) {
                        $sq->withoutGlobalScopes()->where('name', 'like', $term);
                    })
                    ->orWhereHas('purchaseOrder', function ($sq) use ($term) {
                        $sq->withoutGlobalScopes()->where('po_number', 'like', $term);
                    });
            });
        }

        $items = $q->paginate(min((int) $request->query('per_page', 10), 100));

        $base = PurchaseReturn::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        if ($branchId) {
            $base->where('branch_id', $branchId);
        }

        $summary = [
            'total' => (clone $base)->count(),
            'draft' => (clone $base)->where('status', 'draft')->count(),
            'submitted' => (clone $base)->where('status', 'submitted')->count(),
            'approved' => (clone $base)->where('status', 'approved')->count(),
            'posted' => (clone $base)->where('status', 'posted')->count(),
            'cancelled' => (clone $base)->where('status', 'cancelled')->count(),
            'open_value' => round((float) (clone $base)->whereIn('status', ['draft', 'submitted', 'approved'])->sum('total'), 2),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (PurchaseReturn $row) => $this->transform($row))->values(),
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
                    'reason' => $reason !== '' ? $reason : null,
                ],
            ]
        );
    }

    public function show(string $uuid, TenantContext $ctx): JsonResponse
    {
        $row = $this->findReturn($uuid, (int) $ctx->id());
        if (! $row) {
            return ApiResponse::error('Purchase return not found.', 'NOT_FOUND', 404);
        }

        return ApiResponse::success($this->transform($row->load(['supplier', 'purchaseOrder', 'lines.part'])));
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
            'purchase_order_uuid' => ['nullable', 'uuid'],
            'return_date' => ['nullable', 'date'],
            'reason_code' => ['required', 'string', 'max:50'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'tax_amount' => ['nullable', 'numeric', 'min:0'],
            'lines' => ['required', 'array', 'min:1'],
            'lines.*.part_uuid' => ['required', 'uuid'],
            'lines.*.qty' => ['required', 'numeric', 'min:0.001'],
            'lines.*.unit_cost' => ['required', 'numeric', 'min:0'],
            'lines.*.description' => ['nullable', 'string', 'max:255'],
        ]);

        $tenantId = (int) $ctx->id();

        try {
            $row = DB::transaction(function () use ($data, $tenantId, $branchId, $user) {
                $supplierId = $this->resolveSupplierId($tenantId, $data['supplier_uuid'] ?? null);
                $poId = $this->resolvePurchaseOrderId($tenantId, $branchId, $data['purchase_order_uuid'] ?? null);
                if ($poId && ! $supplierId) {
                    $supplierId = PurchaseOrder::query()->withoutGlobalScopes()->whereKey($poId)->value('supplier_id');
                }

                $number = app(NumberSeriesService::class)->allocate($tenantId, $branchId, 'purchase_return');

                $row = PurchaseReturn::query()->withoutGlobalScopes()->create([
                    'uuid' => (string) Str::uuid(),
                    'tenant_id' => $tenantId,
                    'branch_id' => $branchId,
                    'supplier_id' => $supplierId,
                    'purchase_order_id' => $poId,
                    'return_number' => $number,
                    'status' => 'draft',
                    'reason_code' => $data['reason_code'],
                    'return_date' => $data['return_date'] ?? now()->toDateString(),
                    'tax_amount' => $data['tax_amount'] ?? 0,
                    'notes' => $data['notes'] ?? null,
                    'created_by' => $user->id,
                ]);

                $this->syncLines($row, $data['lines'], $tenantId);
                $row->recalculateTotals();

                return $row->fresh(['supplier', 'purchaseOrder', 'lines.part']);
            });
        } catch (\InvalidArgumentException $e) {
            return ApiResponse::error($e->getMessage(), 'VALIDATION_ERROR', 422);
        }

        return ApiResponse::success($this->transform($row), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $row = $this->findReturn($uuid, (int) $ctx->id());
        if (! $row) {
            return ApiResponse::error('Purchase return not found.', 'NOT_FOUND', 404);
        }
        if (! in_array($row->status, ['draft', 'submitted'], true)) {
            return ApiResponse::error('Only draft or submitted returns can be edited.', 'RETURN_LOCKED', 422);
        }

        $data = $request->validate([
            'supplier_uuid' => ['nullable', 'uuid'],
            'purchase_order_uuid' => ['nullable', 'uuid'],
            'return_date' => ['nullable', 'date'],
            'reason_code' => ['sometimes', 'string', 'max:50'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'tax_amount' => ['nullable', 'numeric', 'min:0'],
            'lines' => ['sometimes', 'array', 'min:1'],
            'lines.*.part_uuid' => ['required_with:lines', 'uuid'],
            'lines.*.qty' => ['required_with:lines', 'numeric', 'min:0.001'],
            'lines.*.unit_cost' => ['required_with:lines', 'numeric', 'min:0'],
            'lines.*.description' => ['nullable', 'string', 'max:255'],
        ]);

        $tenantId = (int) $ctx->id();

        try {
            DB::transaction(function () use ($row, $data, $tenantId) {
                if (array_key_exists('supplier_uuid', $data)) {
                    $row->supplier_id = $this->resolveSupplierId($tenantId, $data['supplier_uuid']);
                }
                if (array_key_exists('purchase_order_uuid', $data)) {
                    $row->purchase_order_id = $this->resolvePurchaseOrderId(
                        $tenantId,
                        (int) $row->branch_id,
                        $data['purchase_order_uuid']
                    );
                }
                if (array_key_exists('return_date', $data)) {
                    $row->return_date = $data['return_date'];
                }
                if (array_key_exists('reason_code', $data)) {
                    $row->reason_code = $data['reason_code'];
                }
                if (array_key_exists('notes', $data)) {
                    $row->notes = $data['notes'];
                }
                if (array_key_exists('tax_amount', $data)) {
                    $row->tax_amount = $data['tax_amount'];
                }
                $row->save();

                if (! empty($data['lines'])) {
                    $row->lines()->delete();
                    $this->syncLines($row, $data['lines'], $tenantId);
                }
                $row->recalculateTotals();
            });
        } catch (\InvalidArgumentException $e) {
            return ApiResponse::error($e->getMessage(), 'VALIDATION_ERROR', 422);
        }

        return ApiResponse::success($this->transform($row->fresh(['supplier', 'purchaseOrder', 'lines.part'])));
    }

    public function transition(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        /** @var StaffUser $user */
        $user = $request->user();
        $row = $this->findReturn($uuid, (int) $ctx->id());
        if (! $row) {
            return ApiResponse::error('Purchase return not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'action' => ['required', 'string', 'in:submit,approve,post,cancel'],
        ]);

        $action = $data['action'];
        $map = [
            'submit' => ['from' => ['draft'], 'to' => 'submitted', 'at' => 'submitted_at'],
            'approve' => ['from' => ['draft', 'submitted'], 'to' => 'approved', 'at' => 'approved_at'],
            'post' => ['from' => ['approved'], 'to' => 'posted', 'at' => 'posted_at'],
            'cancel' => ['from' => ['draft', 'submitted', 'approved'], 'to' => 'cancelled', 'at' => 'cancelled_at'],
        ];

        $rule = $map[$action];
        if (! in_array($row->status, $rule['from'], true)) {
            return ApiResponse::error(
                "Cannot {$action} a purchase return in “{$row->status}” status.",
                'INVALID_TRANSITION',
                422
            );
        }

        if ($action === 'post') {
            $branchId = $this->requireBranchId($user);
            if ($branchId instanceof JsonResponse) {
                return $branchId;
            }
            if ((int) $row->branch_id !== $branchId) {
                return ApiResponse::error('Purchase return belongs to another branch.', 'BRANCH_MISMATCH', 422);
            }

            try {
                DB::transaction(function () use ($row, $branchId, $user, $rule) {
                    $row->load(['lines.part']);
                    $stock = app(StockService::class);
                    foreach ($row->lines as $line) {
                        if (! $line->part || (float) $line->qty <= 0) {
                            continue;
                        }
                        $result = $stock->adjust(
                            (int) $row->tenant_id,
                            $branchId,
                            $line->part,
                            -1 * (float) $line->qty,
                            'purchase_return',
                            $user->id
                        );
                        if ($result instanceof JsonResponse) {
                            throw new \RuntimeException($result->getData(true)['error']['message'] ?? 'Stock adjustment failed');
                        }
                    }
                    $row->status = $rule['to'];
                    $row->{$rule['at']} = now();
                    $row->save();
                });
            } catch (\RuntimeException $e) {
                return ApiResponse::error($e->getMessage(), 'POST_FAILED', 422);
            }
        } else {
            $row->status = $rule['to'];
            $row->{$rule['at']} = now();
            $row->save();
        }

        return ApiResponse::success($this->transform($row->fresh(['supplier', 'purchaseOrder', 'lines.part'])));
    }

    /**
     * @param  list<array{part_uuid: string, qty: mixed, unit_cost: mixed, description?: string|null}>  $lines
     */
    protected function syncLines(PurchaseReturn $row, array $lines, int $tenantId): void
    {
        foreach ($lines as $i => $line) {
            $part = Part::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)->where('uuid', $line['part_uuid'])->first();
            if (! $part) {
                throw new \InvalidArgumentException('Part not found: '.$line['part_uuid']);
            }
            $qty = (float) $line['qty'];
            $cost = (float) $line['unit_cost'];
            PurchaseReturnLine::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenantId,
                'purchase_return_id' => $row->id,
                'part_id' => $part->id,
                'description' => $line['description'] ?? $part->name,
                'qty' => $qty,
                'unit_cost' => $cost,
                'line_total' => round($qty * $cost, 2),
                'sort_order' => $i,
            ]);
        }
    }

    protected function resolveSupplierId(int $tenantId, ?string $uuid): ?int
    {
        if (! $uuid) {
            return null;
        }
        $id = Supplier::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $uuid)->value('id');
        if (! $id) {
            throw new \InvalidArgumentException('Supplier not found.');
        }

        return (int) $id;
    }

    protected function resolvePurchaseOrderId(int $tenantId, int $branchId, ?string $uuid): ?int
    {
        if (! $uuid) {
            return null;
        }
        $id = PurchaseOrder::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('uuid', $uuid)
            ->value('id');
        if (! $id) {
            throw new \InvalidArgumentException('Purchase order not found for this branch.');
        }

        return (int) $id;
    }

    protected function findReturn(string $uuid, int $tenantId): ?PurchaseReturn
    {
        return PurchaseReturn::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $uuid)->first();
    }

    protected function transform(PurchaseReturn $row): array
    {
        return [
            'uuid' => $row->uuid,
            'return_number' => $row->return_number,
            'status' => $row->status,
            'reason_code' => $row->reason_code,
            'return_date' => optional($row->return_date)?->toDateString(),
            'subtotal' => $row->subtotal,
            'tax_amount' => $row->tax_amount,
            'total' => $row->total,
            'notes' => $row->notes,
            'submitted_at' => optional($row->submitted_at)?->toIso8601String(),
            'approved_at' => optional($row->approved_at)?->toIso8601String(),
            'posted_at' => optional($row->posted_at)?->toIso8601String(),
            'cancelled_at' => optional($row->cancelled_at)?->toIso8601String(),
            'supplier' => $row->supplier ? [
                'uuid' => $row->supplier->uuid,
                'name' => $row->supplier->name,
                'code' => $row->supplier->code,
            ] : null,
            'purchase_order' => $row->purchaseOrder ? [
                'uuid' => $row->purchaseOrder->uuid,
                'po_number' => $row->purchaseOrder->po_number,
                'status' => $row->purchaseOrder->status,
            ] : null,
            'lines' => $row->relationLoaded('lines')
                ? $row->lines->map(fn (PurchaseReturnLine $l) => [
                    'uuid' => $l->uuid,
                    'part_uuid' => $l->part?->uuid,
                    'sku' => $l->part?->sku,
                    'name' => $l->part?->name,
                    'description' => $l->description,
                    'qty' => $l->qty,
                    'unit_cost' => $l->unit_cost,
                    'line_total' => $l->line_total,
                ])->values()->all()
                : null,
            'line_count' => $row->relationLoaded('lines') ? $row->lines->count() : null,
        ];
    }
}
