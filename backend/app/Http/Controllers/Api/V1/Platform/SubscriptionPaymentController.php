<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Billing\Models\SubscriptionInvoice;
use App\Domain\Billing\Models\SubscriptionPayment;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Models\Tenant;
use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class SubscriptionPaymentController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $tenant = $this->resolveTenantFilter($request);
        $status = $request->query('status');
        $method = $request->query('method');
        $search = $request->query('q');

        $query = SubscriptionPayment::query()
            ->with(['tenant', 'invoice'])
            ->orderByDesc('paid_at')
            ->orderByDesc('id');

        if ($tenant) {
            $query->where('tenant_id', $tenant->id);
        }

        if (is_string($status) && $status !== '') {
            $query->where('status', $status);
        }

        if (is_string($method) && $method !== '') {
            $query->where('method', $method);
        }

        if (is_string($search) && trim($search) !== '') {
            $term = '%'.trim($search).'%';
            $query->where(function ($q) use ($term) {
                $q->where('receipt_number', 'like', $term)
                    ->orWhere('reference_no', 'like', $term)
                    ->orWhere('notes', 'like', $term)
                    ->orWhereHas('invoice', fn ($iq) => $iq->where('invoice_number', 'like', $term))
                    ->orWhereHas('tenant', function ($tq) use ($term) {
                        $tq->where('legal_name', 'like', $term)
                            ->orWhere('trade_name', 'like', $term)
                            ->orWhere('slug', 'like', $term);
                    });
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $summaryQuery = SubscriptionPayment::query();
        if ($tenant) {
            $summaryQuery->where('tenant_id', $tenant->id);
        }

        $completed = (clone $summaryQuery)->where('status', SubscriptionPayment::STATUS_COMPLETED);
        $summary = [
            'total' => (clone $summaryQuery)->count(),
            'completed' => (clone $completed)->count(),
            'pending' => (clone $summaryQuery)->where('status', SubscriptionPayment::STATUS_PENDING)->count(),
            'refunded' => (clone $summaryQuery)->where('status', SubscriptionPayment::STATUS_REFUNDED)->count(),
            'collected' => round((float) (clone $completed)->sum('amount'), 2),
            'collected_this_month' => round((float) (clone $completed)
                ->where('paid_at', '>=', now()->startOfMonth())
                ->sum('amount'), 2),
            'refunded_amount' => round((float) (clone $summaryQuery)
                ->where('status', SubscriptionPayment::STATUS_REFUNDED)
                ->sum('amount'), 2),
        ];

        $openInvoicesQuery = SubscriptionInvoice::query()
            ->with('tenant')
            ->whereIn('status', [SubscriptionInvoice::STATUS_ISSUED, SubscriptionInvoice::STATUS_OVERDUE])
            ->where('amount_due', '>', 0)
            ->orderBy('due_date')
            ->limit(100);

        if ($tenant) {
            $openInvoicesQuery->where('tenant_id', $tenant->id);
        }

        $openInvoices = $openInvoicesQuery
            ->get()
            ->map(fn (SubscriptionInvoice $inv) => [
                'uuid' => $inv->uuid,
                'invoice_number' => $inv->invoice_number,
                'amount_due' => (float) $inv->amount_due,
                'currency' => strtoupper((string) ($inv->currency_code ?: 'INR')),
                'due_date' => optional($inv->due_date)?->toDateString(),
                'garage' => $inv->tenant ? [
                    'uuid' => $inv->tenant->uuid,
                    'slug' => $inv->tenant->slug,
                    'legal_name' => $inv->tenant->legal_name,
                ] : null,
            ])
            ->values()
            ->all();

        return ApiResponse::success(
            [
                'scope' => $tenant ? [
                    'mode' => 'tenant',
                    'uuid' => $tenant->uuid,
                    'slug' => $tenant->slug,
                    'legal_name' => $tenant->legal_name,
                ] : [
                    'mode' => 'platform',
                    'uuid' => null,
                    'slug' => null,
                    'legal_name' => null,
                ],
                'summary' => $summary,
                'methods' => SubscriptionPayment::METHODS,
                'open_invoices' => $openInvoices,
                'payments' => $items->getCollection()->map(fn (SubscriptionPayment $p) => $this->transform($p))->values(),
                'generated_at' => now()->toIso8601String(),
            ],
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
            ]
        );
    }

    public function show(string $uuid): JsonResponse
    {
        $payment = SubscriptionPayment::query()->with(['tenant', 'invoice'])->where('uuid', $uuid)->firstOrFail();

        return ApiResponse::success($this->transform($payment));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'invoice_uuid' => ['required', 'uuid', 'exists:subscription_invoices,uuid'],
            'amount' => ['nullable', 'numeric', 'min:0.01'],
            'method' => ['required', 'string', Rule::in(SubscriptionPayment::METHODS)],
            'reference_no' => ['nullable', 'string', 'max:120'],
            'paid_at' => ['nullable', 'date'],
            'received_by' => ['nullable', 'string', 'max:150'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'status' => ['nullable', Rule::in([SubscriptionPayment::STATUS_COMPLETED, SubscriptionPayment::STATUS_PENDING])],
        ]);

        $invoice = SubscriptionInvoice::query()->with('tenant')->where('uuid', $data['invoice_uuid'])->firstOrFail();

        if ($invoice->status === SubscriptionInvoice::STATUS_VOID) {
            throw ValidationException::withMessages(['invoice_uuid' => ['Cannot record payment against a voided invoice.']]);
        }

        if ($invoice->status === SubscriptionInvoice::STATUS_PAID || (float) $invoice->amount_due <= 0) {
            throw ValidationException::withMessages(['invoice_uuid' => ['This invoice is already fully paid.']]);
        }

        $amount = isset($data['amount']) ? round((float) $data['amount'], 2) : round((float) $invoice->amount_due, 2);
        if ($amount > (float) $invoice->amount_due + 0.001) {
            throw ValidationException::withMessages([
                'amount' => ['Amount cannot exceed the outstanding balance of '.number_format((float) $invoice->amount_due, 2).'.'],
            ]);
        }

        $status = $data['status'] ?? SubscriptionPayment::STATUS_COMPLETED;
        $paidAt = isset($data['paid_at']) ? Carbon::parse($data['paid_at']) : now();

        $payment = DB::transaction(function () use ($invoice, $data, $amount, $status, $paidAt) {
            $payment = $this->createPaymentRecord(
                $invoice,
                $amount,
                $data['method'],
                $data['reference_no'] ?? null,
                $status,
                $paidAt,
                $data['received_by'] ?? null,
                $data['notes'] ?? null,
            );

            if ($status === SubscriptionPayment::STATUS_COMPLETED) {
                $this->applyPaymentToInvoice($invoice, $amount, $paidAt, $data['notes'] ?? null);
            }

            return $payment->fresh()->load(['tenant', 'invoice']);
        });

        return ApiResponse::success($this->transform($payment), status: 201);
    }

    public function refund(string $uuid): JsonResponse
    {
        $payment = SubscriptionPayment::query()->with(['tenant', 'invoice'])->where('uuid', $uuid)->firstOrFail();

        if ($payment->status === SubscriptionPayment::STATUS_REFUNDED) {
            throw ValidationException::withMessages(['status' => ['Payment is already refunded.']]);
        }

        if ($payment->status !== SubscriptionPayment::STATUS_COMPLETED) {
            throw ValidationException::withMessages(['status' => ['Only completed payments can be refunded.']]);
        }

        DB::transaction(function () use ($payment) {
            $payment->status = SubscriptionPayment::STATUS_REFUNDED;
            $payment->refunded_at = now();
            $payment->save();

            $invoice = $payment->invoice;
            if ($invoice && $invoice->status !== SubscriptionInvoice::STATUS_VOID) {
                $invoice->amount_paid = max(0, round((float) $invoice->amount_paid - (float) $payment->amount, 2));
                $invoice->amount_due = max(0, round((float) $invoice->total - (float) $invoice->amount_paid, 2));
                if ((float) $invoice->amount_due > 0) {
                    $invoice->status = $invoice->due_date && $invoice->due_date->isPast()
                        ? SubscriptionInvoice::STATUS_OVERDUE
                        : SubscriptionInvoice::STATUS_ISSUED;
                    $invoice->paid_at = null;
                }
                $invoice->save();
            }
        });

        return ApiResponse::success($this->transform($payment->fresh()->load(['tenant', 'invoice'])));
    }

    public function createPaymentRecord(
        SubscriptionInvoice $invoice,
        float $amount,
        string $method,
        ?string $referenceNo,
        string $status,
        Carbon $paidAt,
        ?string $receivedBy,
        ?string $notes,
    ): SubscriptionPayment {
        return SubscriptionPayment::query()->create([
            'receipt_number' => $this->nextReceiptNumber($paidAt),
            'tenant_id' => $invoice->tenant_id,
            'subscription_invoice_id' => $invoice->id,
            'amount' => $amount,
            'currency_code' => strtoupper((string) ($invoice->currency_code ?: 'INR')),
            'method' => $method,
            'reference_no' => $referenceNo,
            'status' => $status,
            'paid_at' => $paidAt,
            'received_by' => $receivedBy,
            'notes' => $notes,
        ]);
    }

    public function applyPaymentToInvoice(
        SubscriptionInvoice $invoice,
        float $amount,
        Carbon $paidAt,
        ?string $notes,
    ): void {
        $invoice->amount_paid = round((float) $invoice->amount_paid + $amount, 2);
        $invoice->amount_due = max(0, round((float) $invoice->total - (float) $invoice->amount_paid, 2));
        if ((float) $invoice->amount_due <= 0.001) {
            $invoice->amount_due = 0;
            $invoice->status = SubscriptionInvoice::STATUS_PAID;
            $invoice->paid_at = $paidAt;
        } else {
            $invoice->status = $invoice->due_date && $invoice->due_date->isPast()
                ? SubscriptionInvoice::STATUS_OVERDUE
                : SubscriptionInvoice::STATUS_ISSUED;
        }
        if ($notes) {
            $invoice->notes = trim(($invoice->notes ? $invoice->notes."\n" : '').$notes);
        }
        $invoice->save();
    }

    public function nextReceiptNumber(Carbon $paidAt): string
    {
        $prefix = 'RCP-'.$paidAt->format('Ym').'-';

        return DB::transaction(function () use ($prefix) {
            $last = SubscriptionPayment::query()
                ->withTrashed()
                ->where('receipt_number', 'like', $prefix.'%')
                ->orderByDesc('receipt_number')
                ->lockForUpdate()
                ->value('receipt_number');

            $seq = 1;
            if (is_string($last) && preg_match('/-(\d+)$/', $last, $m)) {
                $seq = ((int) $m[1]) + 1;
            }

            return $prefix.str_pad((string) $seq, 4, '0', STR_PAD_LEFT);
        });
    }

    protected function transform(SubscriptionPayment $payment): array
    {
        $tenant = $payment->tenant;
        $invoice = $payment->invoice;

        return [
            'uuid' => $payment->uuid,
            'receipt_number' => $payment->receipt_number,
            'amount' => (float) $payment->amount,
            'currency' => strtoupper((string) ($payment->currency_code ?: 'INR')),
            'method' => $payment->method,
            'reference_no' => $payment->reference_no,
            'status' => $payment->status,
            'paid_at' => optional($payment->paid_at)?->toIso8601String(),
            'received_by' => $payment->received_by,
            'notes' => $payment->notes,
            'refunded_at' => optional($payment->refunded_at)?->toIso8601String(),
            'created_at' => optional($payment->created_at)?->toIso8601String(),
            'invoice' => $invoice ? [
                'uuid' => $invoice->uuid,
                'invoice_number' => $invoice->invoice_number,
                'plan_name' => $invoice->plan_name,
                'period_start' => optional($invoice->period_start)?->toDateString(),
                'period_end' => optional($invoice->period_end)?->toDateString(),
                'total' => (float) $invoice->total,
                'status' => $invoice->status,
            ] : null,
            'garage' => $tenant ? [
                'uuid' => $tenant->uuid,
                'slug' => $tenant->slug,
                'legal_name' => $tenant->legal_name,
                'trade_name' => $tenant->trade_name,
                'tax_id' => $tenant->tax_id,
            ] : null,
            'issuer' => [
                'name' => 'Garage Management System',
                'legal_name' => 'GMS Platform Billing',
                'tagline' => 'SaaS subscription payments',
                'support_email' => 'billing@gms.local',
            ],
        ];
    }

    protected function resolveTenantFilter(Request $request): ?Tenant
    {
        $uuid = $request->query('tenant_uuid');
        if (! is_string($uuid) || $uuid === '') {
            return null;
        }

        return Tenant::query()->where('uuid', $uuid)->first();
    }
}
