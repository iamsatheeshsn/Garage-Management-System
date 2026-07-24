<?php

namespace App\Domain\Billing\Services;

use App\Domain\Billing\Models\Invoice;
use App\Domain\Billing\Models\InvoiceLine;
use App\Domain\Billing\Models\Payment;
use App\Domain\Billing\Models\PaymentAllocation;
use App\Domain\Organization\Services\NumberSeriesService;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\WorkOrder\Enums\WorkOrderStatus;
use App\Domain\WorkOrder\Models\WorkOrder;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class InvoiceService
{
    public function createFromWorkOrder(WorkOrder $workOrder): Invoice|JsonResponse
    {
        $allowed = ['ready'];
        if (! in_array($workOrder->status->value, $allowed, true)) {
            return ApiResponse::error(
                'Work order must be Ready (after QA) before invoicing.',
                'WO_NOT_BILLABLE',
                422
            );
        }

        $existing = Invoice::query()
            ->withoutGlobalScopes()
            ->where('work_order_id', $workOrder->id)
            ->whereNotIn('status', ['void'])
            ->first();

        if ($existing) {
            return ApiResponse::error('Invoice already exists for this work order.', 'INVOICE_EXISTS', 422);
        }

        $lines = $workOrder->lines()->where('is_billable', true)->orderBy('sort_order')->get();
        if ($lines->isEmpty()) {
            return ApiResponse::error('No billable lines on work order.', 'NO_BILLABLE_LINES', 422);
        }

        return DB::transaction(function () use ($workOrder, $lines) {
            $tax = (float) $lines->sum('tax_amount');
            $total = (float) $lines->sum('line_total');
            $subtotal = $total - $tax;

            $number = app(NumberSeriesService::class)->allocate(
                $workOrder->tenant_id,
                $workOrder->branch_id,
                'invoice'
            );

            $invoice = Invoice::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $workOrder->tenant_id,
                'branch_id' => $workOrder->branch_id,
                'work_order_id' => $workOrder->id,
                'customer_id' => $workOrder->customer_id,
                'invoice_number' => $number,
                'status' => 'posted',
                'invoice_date' => now()->toDateString(),
                'subtotal' => $subtotal,
                'discount_amount' => 0,
                'tax_amount' => $tax,
                'total' => $total,
                'amount_paid' => 0,
                'amount_due' => $total,
                'posted_at' => now(),
            ]);

            foreach ($lines as $i => $line) {
                InvoiceLine::query()->create([
                    'tenant_id' => $workOrder->tenant_id,
                    'invoice_id' => $invoice->id,
                    'work_order_line_id' => $line->id,
                    'line_type' => $line->line_type,
                    'description' => $line->description,
                    'qty' => $line->qty,
                    'unit_price' => $line->unit_price,
                    'tax_rate_id' => $line->tax_rate_id,
                    'tax_amount' => $line->tax_amount,
                    'line_total' => $line->line_total,
                    'sort_order' => $i,
                ]);
            }

            if ($workOrder->status === WorkOrderStatus::Ready) {
                $workOrder->status = WorkOrderStatus::Invoiced;
                $workOrder->save();
            }

            return $invoice->load('lines');
        });
    }

    public function recordPayment(Invoice $invoice, float $amount, string $method, ?string $reference = null, ?string $idempotencyKey = null): Payment|JsonResponse
    {
        if ($amount <= 0) {
            return ApiResponse::error('Payment amount must be positive.', 'INVALID_AMOUNT', 422);
        }

        if ($amount > (float) $invoice->amount_due + 0.001) {
            return ApiResponse::error('Payment exceeds amount due.', 'PAYMENT_EXCEEDS_DUE', 422);
        }

        if ($idempotencyKey) {
            $existing = Payment::query()->withoutGlobalScopes()
                ->where('tenant_id', $invoice->tenant_id)
                ->where('idempotency_key', $idempotencyKey)
                ->first();
            if ($existing) {
                return $existing->load('allocations');
            }
        }

        return DB::transaction(function () use ($invoice, $amount, $method, $reference, $idempotencyKey) {
            $receipt = app(NumberSeriesService::class)->allocate(
                $invoice->tenant_id,
                $invoice->branch_id,
                'payment_receipt'
            );

            $payment = Payment::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $invoice->tenant_id,
                'branch_id' => $invoice->branch_id,
                'customer_id' => $invoice->customer_id,
                'receipt_number' => $receipt,
                'method' => $method,
                'status' => 'recorded',
                'amount' => $amount,
                'paid_at' => now(),
                'reference_no' => $reference,
                'idempotency_key' => $idempotencyKey,
            ]);

            PaymentAllocation::query()->create([
                'tenant_id' => $invoice->tenant_id,
                'payment_id' => $payment->id,
                'invoice_id' => $invoice->id,
                'amount' => $amount,
            ]);

            $invoice->amount_paid = (float) $invoice->amount_paid + $amount;
            $invoice->amount_due = max(0, (float) $invoice->total - (float) $invoice->amount_paid);
            $invoice->status = $invoice->amount_due <= 0.001 ? 'paid' : 'partially_paid';
            $invoice->save();

            $wo = WorkOrder::query()->withoutGlobalScopes()->find($invoice->work_order_id);
            if ($wo) {
                $wo->payment_status = $invoice->status;
                if ($invoice->status === 'paid') {
                    $wo->status = WorkOrderStatus::Paid;
                } elseif ($invoice->status === 'partially_paid') {
                    $wo->status = WorkOrderStatus::PartiallyPaid;
                }
                $wo->save();
            }

            return $payment->load('allocations');
        });
    }
}
