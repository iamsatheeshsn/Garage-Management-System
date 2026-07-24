<?php

namespace App\Http\Controllers\Api\V1\Staff\Purchasing;

use App\Domain\Identity\Models\StaffUser;
use App\Domain\Organization\Services\BranchContext;
use App\Domain\Organization\Services\NumberSeriesService;
use App\Domain\Purchasing\Models\PurchaseOrder;
use App\Domain\Purchasing\Models\Supplier;
use App\Domain\Purchasing\Models\SupplierPayment;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Api\V1\Staff\Concerns\ResolvesStaffBranch;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class SupplierPaymentController extends Controller
{
    use ResolvesStaffBranch;

    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $branchId = app(BranchContext::class)->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $method = is_string($request->query('method')) ? trim($request->query('method')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $supplierUuid = is_string($request->query('supplier_uuid')) ? trim($request->query('supplier_uuid')) : '';
        $from = is_string($request->query('from')) ? trim($request->query('from')) : '';
        $to = is_string($request->query('to')) ? trim($request->query('to')) : '';

        $q = SupplierPayment::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with(['supplier', 'purchaseOrder'])
            ->orderByDesc('payment_date')
            ->orderByDesc('id');

        if ($branchId) {
            $q->where('branch_id', $branchId);
        }
        if ($status !== '') {
            $q->where('status', $status);
        }
        if ($method !== '') {
            $q->where('method', $method);
        }
        if ($supplierUuid !== '') {
            $supplierId = Supplier::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)->where('uuid', $supplierUuid)->value('id');
            $q->where('supplier_id', $supplierId ?: -1);
        }
        if ($from !== '') {
            $q->whereDate('payment_date', '>=', $from);
        }
        if ($to !== '') {
            $q->whereDate('payment_date', '<=', $to);
        }
        if ($search !== '') {
            $term = '%'.$search.'%';
            $q->where(function ($query) use ($term) {
                $query->where('payment_number', 'like', $term)
                    ->orWhere('reference_no', 'like', $term)
                    ->orWhere('notes', 'like', $term)
                    ->orWhereHas('supplier', function ($sq) use ($term) {
                        $sq->withoutGlobalScopes()->where('name', 'like', $term);
                    })
                    ->orWhereHas('purchaseOrder', function ($sq) use ($term) {
                        $sq->withoutGlobalScopes()->where('po_number', 'like', $term);
                    });
            });
        }

        $items = $q->paginate(min((int) $request->query('per_page', 10), 100));

        $base = SupplierPayment::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        if ($branchId) {
            $base->where('branch_id', $branchId);
        }

        $posted = (clone $base)->where('status', 'posted');
        $summary = [
            'total' => (clone $base)->count(),
            'posted' => (clone $posted)->count(),
            'voided' => (clone $base)->where('status', 'voided')->count(),
            'paid_total' => round((float) (clone $posted)->sum('amount'), 2),
            'paid_this_month' => round((float) (clone $posted)
                ->whereYear('payment_date', now()->year)
                ->whereMonth('payment_date', now()->month)
                ->sum('amount'), 2),
            'suppliers_paid' => (int) (clone $posted)->selectRaw('COUNT(DISTINCT supplier_id) as c')->value('c'),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (SupplierPayment $p) => $this->transform($p))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'status' => $status !== '' ? $status : null,
                    'method' => $method !== '' ? $method : null,
                    'supplier_uuid' => $supplierUuid !== '' ? $supplierUuid : null,
                    'q' => $search !== '' ? $search : null,
                    'from' => $from !== '' ? $from : null,
                    'to' => $to !== '' ? $to : null,
                ],
            ]
        );
    }

    public function show(string $uuid, TenantContext $ctx): JsonResponse
    {
        $row = $this->find($uuid, (int) $ctx->id());
        if (! $row) {
            return ApiResponse::error('Supplier payment not found.', 'NOT_FOUND', 404);
        }

        return ApiResponse::success($this->transform($row->load(['supplier', 'purchaseOrder'])));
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
            'supplier_uuid' => ['required', 'uuid'],
            'purchase_order_uuid' => ['nullable', 'uuid'],
            'amount' => ['required', 'numeric', 'min:0.01'],
            'method' => ['required', 'string', Rule::in(['cash', 'upi', 'bank_transfer', 'cheque', 'card', 'other'])],
            'payment_date' => ['required', 'date'],
            'reference_no' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $tenantId = (int) $ctx->id();

        try {
            $row = DB::transaction(function () use ($data, $tenantId, $branchId, $user) {
                $supplier = Supplier::query()->withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->where('uuid', $data['supplier_uuid'])
                    ->where('is_active', true)
                    ->first();
                if (! $supplier) {
                    throw new \InvalidArgumentException('Active supplier not found.');
                }

                $poId = null;
                if (! empty($data['purchase_order_uuid'])) {
                    $po = PurchaseOrder::query()->withoutGlobalScopes()
                        ->where('tenant_id', $tenantId)
                        ->where('branch_id', $branchId)
                        ->where('uuid', $data['purchase_order_uuid'])
                        ->first();
                    if (! $po) {
                        throw new \InvalidArgumentException('Purchase order not found for this branch.');
                    }
                    $poId = $po->id;
                    if ($po->supplier_id && (int) $po->supplier_id !== (int) $supplier->id) {
                        throw new \InvalidArgumentException('Purchase order belongs to a different supplier.');
                    }
                }

                $number = app(NumberSeriesService::class)->allocate($tenantId, $branchId, 'supplier_payment');

                return SupplierPayment::query()->withoutGlobalScopes()->create([
                    'uuid' => (string) Str::uuid(),
                    'tenant_id' => $tenantId,
                    'branch_id' => $branchId,
                    'supplier_id' => $supplier->id,
                    'purchase_order_id' => $poId,
                    'payment_number' => $number,
                    'status' => 'posted',
                    'method' => $data['method'],
                    'amount' => $data['amount'],
                    'payment_date' => $data['payment_date'],
                    'reference_no' => $data['reference_no'] ?? null,
                    'notes' => $data['notes'] ?? null,
                    'created_by' => $user->id,
                ])->load(['supplier', 'purchaseOrder']);
            });
        } catch (\InvalidArgumentException $e) {
            return ApiResponse::error($e->getMessage(), 'VALIDATION_ERROR', 422);
        }

        return ApiResponse::success($this->transform($row), status: 201);
    }

    public function voidPayment(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        /** @var StaffUser $user */
        $user = $request->user();
        $row = $this->find($uuid, (int) $ctx->id());
        if (! $row) {
            return ApiResponse::error('Supplier payment not found.', 'NOT_FOUND', 404);
        }
        if ($row->status === 'voided') {
            return ApiResponse::error('Payment is already voided.', 'ALREADY_VOIDED', 422);
        }

        $data = $request->validate([
            'void_reason' => ['nullable', 'string', 'max:255'],
        ]);

        $row->status = 'voided';
        $row->voided_at = now();
        $row->voided_by = $user->id;
        $row->void_reason = $data['void_reason'] ?? 'Voided by user';
        $row->save();

        return ApiResponse::success($this->transform($row->fresh(['supplier', 'purchaseOrder'])));
    }

    protected function find(string $uuid, int $tenantId): ?SupplierPayment
    {
        return SupplierPayment::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $uuid)->first();
    }

    protected function transform(SupplierPayment $p): array
    {
        return [
            'uuid' => $p->uuid,
            'payment_number' => $p->payment_number,
            'status' => $p->status,
            'method' => $p->method,
            'amount' => $p->amount,
            'payment_date' => optional($p->payment_date)?->toDateString(),
            'reference_no' => $p->reference_no,
            'notes' => $p->notes,
            'voided_at' => optional($p->voided_at)?->toIso8601String(),
            'void_reason' => $p->void_reason,
            'created_at' => optional($p->created_at)?->toIso8601String(),
            'supplier' => $p->supplier ? [
                'uuid' => $p->supplier->uuid,
                'name' => $p->supplier->name,
                'code' => $p->supplier->code,
            ] : null,
            'purchase_order' => $p->purchaseOrder ? [
                'uuid' => $p->purchaseOrder->uuid,
                'po_number' => $p->purchaseOrder->po_number,
                'status' => $p->purchaseOrder->status,
                'total' => $p->purchaseOrder->total,
            ] : null,
        ];
    }
}
