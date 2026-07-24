<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Billing\Models\SubscriptionInvoice;
use App\Domain\Billing\Models\SubscriptionPayment;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Enums\TenantStatus;
use App\Domain\Tenancy\Models\Plan;
use App\Domain\Tenancy\Models\Tenant;
use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class SubscriptionInvoiceController extends Controller
{
    private const DEFAULT_MONTHLY = [
        'starter' => 1999.0,
        'growth' => 4999.0,
        'enterprise' => 14999.0,
    ];

    public function index(Request $request): JsonResponse
    {
        $this->refreshOverdueBatch();

        $tenant = $this->resolveTenantFilter($request);
        $status = $request->query('status');
        $search = $request->query('q');

        $query = SubscriptionInvoice::query()
            ->with(['tenant', 'plan'])
            ->orderByDesc('invoice_date')
            ->orderByDesc('id');

        if ($tenant) {
            $query->where('tenant_id', $tenant->id);
        }

        if (is_string($status) && $status !== '') {
            $query->where('status', $status);
        }

        if (is_string($search) && trim($search) !== '') {
            $term = '%'.trim($search).'%';
            $query->where(function ($q) use ($term) {
                $q->where('invoice_number', 'like', $term)
                    ->orWhere('plan_name', 'like', $term)
                    ->orWhere('plan_code', 'like', $term)
                    ->orWhere('billing_name', 'like', $term)
                    ->orWhereHas('tenant', function ($tq) use ($term) {
                        $tq->where('legal_name', 'like', $term)
                            ->orWhere('trade_name', 'like', $term)
                            ->orWhere('slug', 'like', $term);
                    });
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $summaryQuery = SubscriptionInvoice::query();
        if ($tenant) {
            $summaryQuery->where('tenant_id', $tenant->id);
        }

        $summary = [
            'total' => (clone $summaryQuery)->count(),
            'issued' => (clone $summaryQuery)->where('status', SubscriptionInvoice::STATUS_ISSUED)->count(),
            'overdue' => (clone $summaryQuery)->where('status', SubscriptionInvoice::STATUS_OVERDUE)->count(),
            'paid' => (clone $summaryQuery)->where('status', SubscriptionInvoice::STATUS_PAID)->count(),
            'void' => (clone $summaryQuery)->where('status', SubscriptionInvoice::STATUS_VOID)->count(),
            'outstanding' => round((float) (clone $summaryQuery)
                ->whereIn('status', [SubscriptionInvoice::STATUS_ISSUED, SubscriptionInvoice::STATUS_OVERDUE])
                ->sum('amount_due'), 2),
            'collected' => round((float) (clone $summaryQuery)
                ->where('status', SubscriptionInvoice::STATUS_PAID)
                ->sum('amount_paid'), 2),
            'collected_this_month' => round((float) (clone $summaryQuery)
                ->where('status', SubscriptionInvoice::STATUS_PAID)
                ->where('paid_at', '>=', now()->startOfMonth())
                ->sum('amount_paid'), 2),
        ];

        $garages = Tenant::query()
            ->with('plan')
            ->orderBy('legal_name')
            ->get()
            ->map(fn (Tenant $t) => [
                'uuid' => $t->uuid,
                'slug' => $t->slug,
                'legal_name' => $t->legal_name,
                'status' => $t->status instanceof TenantStatus ? $t->status->value : (string) $t->status,
                'currency' => strtoupper((string) ($t->currency_code ?: 'INR')),
                'plan' => $t->plan ? [
                    'code' => $t->plan->code,
                    'name' => $t->plan->name,
                    'monthly_price' => $this->monthlyPrice($t->plan),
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
                'garages' => $garages,
                'invoices' => $items->getCollection()->map(fn (SubscriptionInvoice $inv) => $this->transform($inv))->values(),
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
        $invoice = SubscriptionInvoice::query()->with(['tenant', 'plan'])->where('uuid', $uuid)->firstOrFail();
        $invoice->refreshOverdueStatus();

        return ApiResponse::success($this->transform($invoice->fresh()->load(['tenant', 'plan'])));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'tenant_uuid' => ['required', 'uuid', 'exists:tenants,uuid'],
            'period_start' => ['nullable', 'date'],
            'period_end' => ['nullable', 'date', 'after_or_equal:period_start'],
            'invoice_date' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date'],
            'tax_amount' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'status' => ['nullable', Rule::in([SubscriptionInvoice::STATUS_DRAFT, SubscriptionInvoice::STATUS_ISSUED])],
        ]);

        $tenant = Tenant::query()->with('plan')->where('uuid', $data['tenant_uuid'])->firstOrFail();
        $periodStart = isset($data['period_start'])
            ? Carbon::parse($data['period_start'])->startOfDay()
            : now()->startOfMonth();
        $periodEnd = isset($data['period_end'])
            ? Carbon::parse($data['period_end'])->startOfDay()
            : $periodStart->copy()->endOfMonth()->startOfDay();

        $dup = SubscriptionInvoice::query()
            ->where('tenant_id', $tenant->id)
            ->whereDate('period_start', $periodStart->toDateString())
            ->whereDate('period_end', $periodEnd->toDateString())
            ->whereNotIn('status', [SubscriptionInvoice::STATUS_VOID])
            ->exists();

        if ($dup) {
            throw ValidationException::withMessages([
                'period_start' => ['An invoice already exists for this garage and billing period.'],
            ]);
        }

        $invoice = $this->buildInvoice(
            $tenant,
            $periodStart,
            $periodEnd,
            isset($data['invoice_date']) ? Carbon::parse($data['invoice_date']) : now(),
            isset($data['due_date']) ? Carbon::parse($data['due_date']) : null,
            (float) ($data['tax_amount'] ?? 0),
            $data['notes'] ?? null,
            $data['status'] ?? SubscriptionInvoice::STATUS_ISSUED,
        );

        return ApiResponse::success($this->transform($invoice->load(['tenant', 'plan'])), status: 201);
    }

    public function generate(Request $request): JsonResponse
    {
        $data = $request->validate([
            'period_start' => ['nullable', 'date'],
            'period_end' => ['nullable', 'date', 'after_or_equal:period_start'],
            'due_days' => ['nullable', 'integer', 'min:1', 'max:90'],
            'tenant_uuid' => ['nullable', 'uuid', 'exists:tenants,uuid'],
        ]);

        $periodStart = isset($data['period_start'])
            ? Carbon::parse($data['period_start'])->startOfDay()
            : now()->startOfMonth();
        $periodEnd = isset($data['period_end'])
            ? Carbon::parse($data['period_end'])->startOfDay()
            : $periodStart->copy()->endOfMonth()->startOfDay();
        $dueDays = (int) ($data['due_days'] ?? 15);

        $tenants = Tenant::query()->with('plan');
        if (! empty($data['tenant_uuid'])) {
            $tenants->where('uuid', $data['tenant_uuid']);
        } else {
            $tenants->whereIn('status', [TenantStatus::Active, TenantStatus::PastDue]);
        }

        $created = [];
        $skipped = 0;

        DB::transaction(function () use ($tenants, $periodStart, $periodEnd, $dueDays, &$created, &$skipped) {
            foreach ($tenants->get() as $tenant) {
                $exists = SubscriptionInvoice::query()
                    ->where('tenant_id', $tenant->id)
                    ->whereDate('period_start', $periodStart->toDateString())
                    ->whereDate('period_end', $periodEnd->toDateString())
                    ->whereNotIn('status', [SubscriptionInvoice::STATUS_VOID])
                    ->exists();

                if ($exists) {
                    $skipped++;

                    continue;
                }

                $created[] = $this->transform($this->buildInvoice(
                    $tenant,
                    $periodStart,
                    $periodEnd,
                    now(),
                    now()->addDays($dueDays),
                    0,
                    null,
                    SubscriptionInvoice::STATUS_ISSUED,
                )->load(['tenant', 'plan']));
            }
        });

        return ApiResponse::success([
            'created_count' => count($created),
            'skipped_count' => $skipped,
            'period_start' => $periodStart->toDateString(),
            'period_end' => $periodEnd->toDateString(),
            'invoices' => $created,
        ]);
    }

    public function markPaid(Request $request, string $uuid): JsonResponse
    {
        $data = $request->validate([
            'amount' => ['nullable', 'numeric', 'min:0.01'],
            'method' => ['nullable', 'string', Rule::in(SubscriptionPayment::METHODS)],
            'reference_no' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $invoice = SubscriptionInvoice::query()->with(['tenant', 'plan'])->where('uuid', $uuid)->firstOrFail();

        if ($invoice->status === SubscriptionInvoice::STATUS_VOID) {
            throw ValidationException::withMessages(['status' => ['Voided invoices cannot be marked paid.']]);
        }

        if ($invoice->status === SubscriptionInvoice::STATUS_PAID) {
            throw ValidationException::withMessages(['status' => ['Invoice is already paid.']]);
        }

        $amount = isset($data['amount']) ? (float) $data['amount'] : (float) $invoice->amount_due;
        $method = $data['method'] ?? 'bank_transfer';
        $paidAt = now();

        DB::transaction(function () use ($invoice, $amount, $method, $data, $paidAt) {
            $payments = app(SubscriptionPaymentController::class);
            $payments->createPaymentRecord(
                $invoice,
                $amount,
                $method,
                $data['reference_no'] ?? null,
                SubscriptionPayment::STATUS_COMPLETED,
                $paidAt,
                null,
                $data['notes'] ?? null,
            );
            $payments->applyPaymentToInvoice($invoice, $amount, $paidAt, $data['notes'] ?? null);
        });

        return ApiResponse::success($this->transform($invoice->fresh()->load(['tenant', 'plan'])));
    }

    public function voidInvoice(string $uuid): JsonResponse
    {
        $invoice = SubscriptionInvoice::query()->with(['tenant', 'plan'])->where('uuid', $uuid)->firstOrFail();

        if ($invoice->status === SubscriptionInvoice::STATUS_PAID) {
            throw ValidationException::withMessages(['status' => ['Paid invoices cannot be voided. Issue a credit instead.']]);
        }

        if ($invoice->status === SubscriptionInvoice::STATUS_VOID) {
            throw ValidationException::withMessages(['status' => ['Invoice is already void.']]);
        }

        $invoice->status = SubscriptionInvoice::STATUS_VOID;
        $invoice->voided_at = now();
        $invoice->amount_due = 0;
        $invoice->save();

        return ApiResponse::success($this->transform($invoice->fresh()->load(['tenant', 'plan'])));
    }

    protected function buildInvoice(
        Tenant $tenant,
        Carbon $periodStart,
        Carbon $periodEnd,
        Carbon $invoiceDate,
        ?Carbon $dueDate,
        float $taxAmount,
        ?string $notes,
        string $status,
    ): SubscriptionInvoice {
        $plan = $tenant->plan;
        $subtotal = $this->monthlyPrice($plan);
        $tax = round(max(0, $taxAmount), 2);
        $total = round($subtotal + $tax, 2);
        $due = $dueDate ?: $invoiceDate->copy()->addDays(15);
        $planLabel = $plan?->name ?: 'Subscription';

        return SubscriptionInvoice::query()->create([
            'invoice_number' => $this->nextInvoiceNumber($invoiceDate),
            'tenant_id' => $tenant->id,
            'plan_id' => $plan?->id,
            'plan_code' => $plan?->code,
            'plan_name' => $plan?->name,
            'status' => $status,
            'period_start' => $periodStart->toDateString(),
            'period_end' => $periodEnd->toDateString(),
            'invoice_date' => $invoiceDate->toDateString(),
            'due_date' => $due->toDateString(),
            'currency_code' => strtoupper((string) ($tenant->currency_code ?: 'INR')),
            'subtotal' => $subtotal,
            'tax_amount' => $tax,
            'total' => $total,
            'amount_paid' => 0,
            'amount_due' => $total,
            'line_description' => sprintf(
                '%s plan — %s to %s',
                $planLabel,
                $periodStart->format('M j, Y'),
                $periodEnd->format('M j, Y')
            ),
            'billing_name' => $tenant->legal_name,
            'billing_email' => null,
            'notes' => $notes,
        ]);
    }

    protected function nextInvoiceNumber(Carbon $invoiceDate): string
    {
        $prefix = 'SUB-'.$invoiceDate->format('Ym').'-';

        return DB::transaction(function () use ($prefix) {
            $last = SubscriptionInvoice::query()
                ->withTrashed()
                ->where('invoice_number', 'like', $prefix.'%')
                ->orderByDesc('invoice_number')
                ->lockForUpdate()
                ->value('invoice_number');

            $seq = 1;
            if (is_string($last) && preg_match('/-(\d+)$/', $last, $m)) {
                $seq = ((int) $m[1]) + 1;
            }

            return $prefix.str_pad((string) $seq, 4, '0', STR_PAD_LEFT);
        });
    }

    protected function transform(SubscriptionInvoice $invoice): array
    {
        $tenant = $invoice->tenant;

        return [
            'uuid' => $invoice->uuid,
            'invoice_number' => $invoice->invoice_number,
            'status' => $invoice->status,
            'period_start' => optional($invoice->period_start)?->toDateString(),
            'period_end' => optional($invoice->period_end)?->toDateString(),
            'invoice_date' => optional($invoice->invoice_date)?->toDateString(),
            'due_date' => optional($invoice->due_date)?->toDateString(),
            'currency' => strtoupper((string) ($invoice->currency_code ?: 'INR')),
            'subtotal' => (float) $invoice->subtotal,
            'tax_amount' => (float) $invoice->tax_amount,
            'total' => (float) $invoice->total,
            'amount_paid' => (float) $invoice->amount_paid,
            'amount_due' => (float) $invoice->amount_due,
            'line_description' => $invoice->line_description,
            'billing_name' => $invoice->billing_name,
            'billing_email' => $invoice->billing_email,
            'notes' => $invoice->notes,
            'paid_at' => optional($invoice->paid_at)?->toIso8601String(),
            'voided_at' => optional($invoice->voided_at)?->toIso8601String(),
            'created_at' => optional($invoice->created_at)?->toIso8601String(),
            'plan' => [
                'code' => $invoice->plan_code,
                'name' => $invoice->plan_name,
            ],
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
                'tagline' => 'SaaS subscription billing',
                'support_email' => 'billing@gms.local',
            ],
        ];
    }

    protected function monthlyPrice(?Plan $plan): float
    {
        if (! $plan) {
            return 0.0;
        }
        $meta = is_array($plan->meta_json) ? $plan->meta_json : [];
        if (isset($meta['monthly_price']) && is_numeric($meta['monthly_price'])) {
            return round((float) $meta['monthly_price'], 2);
        }

        return self::DEFAULT_MONTHLY[$plan->code] ?? 0.0;
    }

    protected function refreshOverdueBatch(): void
    {
        SubscriptionInvoice::query()
            ->where('status', SubscriptionInvoice::STATUS_ISSUED)
            ->whereDate('due_date', '<', now()->toDateString())
            ->where('amount_due', '>', 0)
            ->update(['status' => SubscriptionInvoice::STATUS_OVERDUE]);

        SubscriptionInvoice::query()
            ->where('status', SubscriptionInvoice::STATUS_OVERDUE)
            ->whereDate('due_date', '>=', now()->toDateString())
            ->update(['status' => SubscriptionInvoice::STATUS_ISSUED]);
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
