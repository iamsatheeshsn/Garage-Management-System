<?php

namespace App\Http\Controllers\Api\V1\Staff\Billing;

use App\Domain\Billing\Models\Invoice;
use App\Domain\Billing\Services\InvoiceService;
use App\Domain\Organization\Services\BranchContext;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Domain\WorkOrder\Models\WorkOrder;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InvoiceController extends Controller
{
    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $dateFrom = is_string($request->query('date_from')) ? trim($request->query('date_from')) : '';
        $dateTo = is_string($request->query('date_to')) ? trim($request->query('date_to')) : '';

        $q = Invoice::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with([
                'customer' => fn ($rel) => $rel->withoutGlobalScopes(),
                'workOrder' => fn ($rel) => $rel->withoutGlobalScopes()->with([
                    'vehicle' => fn ($vq) => $vq->withoutGlobalScopes(),
                ]),
                'branch' => fn ($rel) => $rel->withoutGlobalScopes(),
            ])
            ->orderByDesc('id');

        if ($branchId = app(BranchContext::class)->id()) {
            $q->where('branch_id', $branchId);
        }

        if ($status !== '') {
            if ($status === 'open') {
                $q->whereIn('status', ['posted', 'partially_paid']);
            } elseif ($status === 'due') {
                $q->where('amount_due', '>', 0)->whereNotIn('status', ['void', 'draft']);
            } else {
                $q->where('status', $status);
            }
        }

        if ($dateFrom !== '') {
            $q->whereDate('invoice_date', '>=', $dateFrom);
        }
        if ($dateTo !== '') {
            $q->whereDate('invoice_date', '<=', $dateTo);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $q->where(function ($inner) use ($term, $tenantId) {
                $inner->where('invoice_number', 'like', $term)
                    ->orWhere('notes', 'like', $term)
                    ->orWhereHas('customer', function ($cq) use ($term, $tenantId) {
                        $cq->withoutGlobalScopes()
                            ->where('tenant_id', $tenantId)
                            ->where(function ($c) use ($term) {
                                $c->where('display_name', 'like', $term)
                                    ->orWhere('phone', 'like', $term)
                                    ->orWhere('email', 'like', $term);
                            });
                    })
                    ->orWhereHas('workOrder', function ($wq) use ($term, $tenantId) {
                        $wq->withoutGlobalScopes()
                            ->where('tenant_id', $tenantId)
                            ->where('wo_number', 'like', $term);
                    });
            });
        }

        $items = $q->paginate(min((int) $request->query('per_page', 10), 100));

        $base = Invoice::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        if ($branchId = app(BranchContext::class)->id()) {
            $base->where('branch_id', $branchId);
        }

        $summary = [
            'total' => (clone $base)->count(),
            'posted' => (clone $base)->where('status', 'posted')->count(),
            'partially_paid' => (clone $base)->where('status', 'partially_paid')->count(),
            'paid' => (clone $base)->where('status', 'paid')->count(),
            'voided' => (clone $base)->where('status', 'void')->count(),
            'open_value' => (float) (clone $base)->where('amount_due', '>', 0)->whereNotIn('status', ['void', 'draft'])->sum('amount_due'),
            'paid_total' => (float) (clone $base)->sum('amount_paid'),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (Invoice $i) => $this->transform($i))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'status' => $status !== '' ? $status : null,
                    'q' => $search !== '' ? $search : null,
                    'date_from' => $dateFrom !== '' ? $dateFrom : null,
                    'date_to' => $dateTo !== '' ? $dateTo : null,
                ],
            ]
        );
    }

    public function show(string $uuid, TenantContext $ctx): JsonResponse
    {
        $invoice = Invoice::query()->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())
            ->where('uuid', $uuid)
            ->with([
                'lines',
                'customer' => fn ($rel) => $rel->withoutGlobalScopes(),
                'workOrder' => fn ($rel) => $rel->withoutGlobalScopes()->with([
                    'vehicle' => fn ($vq) => $vq->withoutGlobalScopes(),
                ]),
                'branch' => fn ($rel) => $rel->withoutGlobalScopes(),
            ])
            ->first();

        if (! $invoice) {
            return ApiResponse::error('Invoice not found.', 'NOT_FOUND', 404);
        }

        return ApiResponse::success($this->transform($invoice, true));
    }

    public function createFromWorkOrder(string $uuid, TenantContext $ctx): JsonResponse
    {
        $wo = WorkOrder::query()->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())->where('uuid', $uuid)->with('lines')->first();
        if (! $wo) {
            return ApiResponse::error('Work order not found.', 'NOT_FOUND', 404);
        }

        $result = app(InvoiceService::class)->createFromWorkOrder($wo);
        if ($result instanceof JsonResponse) {
            return $result;
        }

        $result->load([
            'lines',
            'customer' => fn ($rel) => $rel->withoutGlobalScopes(),
            'workOrder' => fn ($rel) => $rel->withoutGlobalScopes()->with([
                'vehicle' => fn ($vq) => $vq->withoutGlobalScopes(),
            ]),
            'branch' => fn ($rel) => $rel->withoutGlobalScopes(),
        ]);

        return ApiResponse::success($this->transform($result, true), status: 201);
    }

    public function recordPayment(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $invoice = Invoice::query()->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())->where('uuid', $uuid)->first();
        if (! $invoice) {
            return ApiResponse::error('Invoice not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01'],
            'method' => ['required', 'string', 'max:30'],
            'reference_no' => ['nullable', 'string', 'max:100'],
            'idempotency_key' => ['nullable', 'string', 'max:80'],
        ]);

        $result = app(InvoiceService::class)->recordPayment(
            $invoice,
            (float) $data['amount'],
            $data['method'],
            $data['reference_no'] ?? null,
            $data['idempotency_key'] ?? null
        );
        if ($result instanceof JsonResponse) {
            return $result;
        }

        $fresh = $invoice->fresh()->load([
            'lines',
            'customer' => fn ($rel) => $rel->withoutGlobalScopes(),
            'workOrder' => fn ($rel) => $rel->withoutGlobalScopes()->with([
                'vehicle' => fn ($vq) => $vq->withoutGlobalScopes(),
            ]),
            'branch' => fn ($rel) => $rel->withoutGlobalScopes(),
        ]);

        return ApiResponse::success([
            'uuid' => $result->uuid,
            'receipt_number' => $result->receipt_number,
            'method' => $result->method,
            'amount' => $result->amount,
            'status' => $result->status,
            'paid_at' => $result->paid_at?->toIso8601String(),
            'invoice' => $this->transform($fresh, true),
        ], status: 201);
    }

    protected function transform(Invoice $i, bool $withLines = false): array
    {
        $vehicle = $i->workOrder?->vehicle;

        $payload = [
            'uuid' => $i->uuid,
            'invoice_number' => $i->invoice_number,
            'status' => $i->status,
            'invoice_date' => $i->invoice_date?->toDateString(),
            'due_date' => $i->due_date?->toDateString(),
            'subtotal' => $i->subtotal,
            'discount_amount' => $i->discount_amount,
            'tax_amount' => $i->tax_amount,
            'total' => $i->total,
            'amount_paid' => $i->amount_paid,
            'amount_due' => $i->amount_due,
            'posted_at' => $i->posted_at?->toIso8601String(),
            'notes' => $i->notes,
            'branch' => $i->relationLoaded('branch') && $i->branch ? [
                'uuid' => $i->branch->uuid,
                'code' => $i->branch->code,
                'name' => $i->branch->name,
            ] : null,
            'customer' => $i->relationLoaded('customer') && $i->customer ? [
                'uuid' => $i->customer->uuid,
                'display_name' => $i->customer->display_name,
                'phone' => $i->customer->phone,
                'email' => $i->customer->email,
                'tax_id' => $i->customer->tax_id,
            ] : null,
            'work_order' => $i->relationLoaded('workOrder') && $i->workOrder ? [
                'uuid' => $i->workOrder->uuid,
                'wo_number' => $i->workOrder->wo_number,
                'status' => $i->workOrder->status?->value ?? $i->workOrder->status,
            ] : null,
            'vehicle' => $vehicle ? [
                'uuid' => $vehicle->uuid,
                'plate_no' => $vehicle->plate_no,
                'make' => $vehicle->make,
                'model' => $vehicle->model,
            ] : null,
        ];

        if ($withLines || $i->relationLoaded('lines')) {
            $payload['lines'] = $i->lines->map(fn ($l) => [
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
