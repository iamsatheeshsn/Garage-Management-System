<?php

namespace App\Http\Controllers\Api\V1\Customer;

use App\Domain\Billing\Models\Invoice;
use App\Domain\Identity\Models\CustomerUser;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Api\V1\Customer\Concerns\ResolvesLinkedCustomer;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InvoiceController extends Controller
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

        $rows = Invoice::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())
            ->where('customer_id', $customer->id)
            ->whereNotIn('status', ['void', 'draft'])
            ->with(['workOrder.vehicle'])
            ->orderByDesc('id')
            ->limit(50)
            ->get()
            ->map(fn (Invoice $i) => [
                'uuid' => $i->uuid,
                'invoice_number' => $i->invoice_number,
                'status' => $i->status,
                'invoice_date' => $i->invoice_date?->toDateString(),
                'due_date' => $i->due_date?->toDateString(),
                'subtotal' => $i->subtotal,
                'tax_amount' => $i->tax_amount,
                'total' => $i->total,
                'amount_paid' => $i->amount_paid,
                'amount_due' => $i->amount_due,
                'vehicle' => $i->workOrder?->vehicle ? [
                    'uuid' => $i->workOrder->vehicle->uuid,
                    'plate_no' => $i->workOrder->vehicle->plate_no,
                ] : null,
            ]);

        return ApiResponse::success($rows);
    }

    public function show(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        /** @var CustomerUser $user */
        $user = $request->user();
        $customer = $this->requireCustomer($user);
        if ($customer instanceof JsonResponse) {
            return $customer;
        }

        $invoice = Invoice::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())
            ->where('customer_id', $customer->id)
            ->where('uuid', $uuid)
            ->with(['lines', 'workOrder.vehicle', 'branch'])
            ->first();

        if (! $invoice) {
            return ApiResponse::error('Invoice not found.', 'NOT_FOUND', 404);
        }

        return ApiResponse::success([
            'uuid' => $invoice->uuid,
            'invoice_number' => $invoice->invoice_number,
            'status' => $invoice->status,
            'invoice_date' => $invoice->invoice_date?->toDateString(),
            'due_date' => $invoice->due_date?->toDateString(),
            'subtotal' => $invoice->subtotal,
            'discount_amount' => $invoice->discount_amount,
            'tax_amount' => $invoice->tax_amount,
            'total' => $invoice->total,
            'amount_paid' => $invoice->amount_paid,
            'amount_due' => $invoice->amount_due,
            'notes' => $invoice->notes,
            'branch' => $invoice->branch ? [
                'name' => $invoice->branch->name,
                'city' => $invoice->branch->city,
                'phone' => $invoice->branch->phone,
            ] : null,
            'vehicle' => $invoice->workOrder?->vehicle ? [
                'uuid' => $invoice->workOrder->vehicle->uuid,
                'plate_no' => $invoice->workOrder->vehicle->plate_no,
            ] : null,
            'work_order' => $invoice->workOrder ? [
                'uuid' => $invoice->workOrder->uuid,
                'wo_number' => $invoice->workOrder->wo_number,
            ] : null,
            'lines' => $invoice->lines->map(fn ($l) => [
                'description' => $l->description,
                'qty' => $l->qty,
                'unit_price' => $l->unit_price,
                'line_total' => $l->line_total,
            ])->values(),
        ]);
    }
}
