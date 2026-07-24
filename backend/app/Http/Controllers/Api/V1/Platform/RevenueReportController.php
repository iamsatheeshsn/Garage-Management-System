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

class RevenueReportController extends Controller
{
    private const DEFAULT_MONTHLY = [
        'starter' => 1999.0,
        'growth' => 4999.0,
        'enterprise' => 14999.0,
    ];

    public function __invoke(Request $request): JsonResponse
    {
        $from = $this->parseDate($request->query('from'), now()->startOfMonth()->subMonths(5)->toDateString());
        $to = $this->parseDate($request->query('to'), now()->toDateString());
        if ($from->gt($to)) {
            [$from, $to] = [$to->copy()->startOfDay(), $from->copy()->endOfDay()];
        } else {
            $from = $from->startOfDay();
            $to = $to->endOfDay();
        }

        $planCode = is_string($request->query('plan_code')) ? trim($request->query('plan_code')) : '';
        $tenant = $this->resolveTenantFilter($request);

        $paymentQuery = SubscriptionPayment::query()
            ->with(['tenant.plan', 'invoice'])
            ->whereBetween('paid_at', [$from, $to]);

        if ($tenant) {
            $paymentQuery->where('tenant_id', $tenant->id);
        }

        if ($planCode !== '') {
            $paymentQuery->whereHas('tenant.plan', fn ($q) => $q->where('code', $planCode));
        }

        $payments = (clone $paymentQuery)->orderByDesc('paid_at')->get();

        $completed = $payments->where('status', SubscriptionPayment::STATUS_COMPLETED);
        $refunded = $payments->where('status', SubscriptionPayment::STATUS_REFUNDED);
        $pending = $payments->where('status', SubscriptionPayment::STATUS_PENDING);

        $collected = round((float) $completed->sum('amount'), 2);
        $refundedTotal = round((float) $refunded->sum('amount'), 2);
        $pendingTotal = round((float) $pending->sum('amount'), 2);
        $netCollected = round($collected - $refundedTotal, 2);

        $currency = $tenant?->currency_code
            ?: ($completed->first()?->currency_code ?: 'INR');
        $currency = strtoupper((string) $currency);

        // Invoice activity in range
        $invoiceQuery = SubscriptionInvoice::query()->with(['tenant.plan', 'plan']);
        if ($tenant) {
            $invoiceQuery->where('tenant_id', $tenant->id);
        }
        if ($planCode !== '') {
            $invoiceQuery->where(function ($q) use ($planCode) {
                $q->whereHas('plan', fn ($p) => $p->where('code', $planCode))
                    ->orWhereHas('tenant.plan', fn ($p) => $p->where('code', $planCode));
            });
        }
        $invoicesInRange = (clone $invoiceQuery)
            ->whereBetween('invoice_date', [$from->toDateString(), $to->toDateString()])
            ->get();

        $invoiced = round((float) $invoicesInRange->sum('total'), 2);
        $invoicePaid = round((float) $invoicesInRange->where('status', SubscriptionInvoice::STATUS_PAID)->sum('total'), 2);
        $invoiceOpen = round(
            (float) $invoicesInRange
                ->whereIn('status', [SubscriptionInvoice::STATUS_ISSUED, SubscriptionInvoice::STATUS_OVERDUE])
                ->sum('amount_due'),
            2
        );

        // Current MRR snapshot (not date-filtered — live book)
        $mrrSnapshot = $this->mrrSnapshot($tenant, $planCode !== '' ? $planCode : null);

        $byMethod = [];
        foreach ($completed as $p) {
            $m = $p->method ?: 'other';
            if (! isset($byMethod[$m])) {
                $byMethod[$m] = ['method' => $m, 'count' => 0, 'amount' => 0.0];
            }
            $byMethod[$m]['count']++;
            $byMethod[$m]['amount'] += (float) $p->amount;
        }
        $byMethod = array_values(array_map(function (array $r) {
            $r['amount'] = round($r['amount'], 2);

            return $r;
        }, $byMethod));
        usort($byMethod, fn ($a, $b) => $b['amount'] <=> $a['amount']);

        $byPlan = [];
        foreach ($completed as $p) {
            $plan = $p->tenant?->plan;
            $code = $plan?->code ?: 'unassigned';
            $name = $plan?->name ?: 'Unassigned';
            if (! isset($byPlan[$code])) {
                $byPlan[$code] = ['code' => $code, 'name' => $name, 'count' => 0, 'amount' => 0.0];
            }
            $byPlan[$code]['count']++;
            $byPlan[$code]['amount'] += (float) $p->amount;
        }
        $byPlan = array_values(array_map(function (array $r) {
            $r['amount'] = round($r['amount'], 2);

            return $r;
        }, $byPlan));
        usort($byPlan, fn ($a, $b) => $b['amount'] <=> $a['amount']);

        $trend = $this->collectionTrend($from, $to, $tenant?->id, $planCode !== '' ? $planCode : null);

        $lines = $payments->map(function (SubscriptionPayment $p) {
            return [
                'uuid' => $p->uuid,
                'receipt_number' => $p->receipt_number,
                'paid_at' => optional($p->paid_at)?->toIso8601String(),
                'garage' => $p->tenant?->legal_name,
                'slug' => $p->tenant?->slug,
                'plan' => $p->tenant?->plan?->name,
                'plan_code' => $p->tenant?->plan?->code,
                'invoice_number' => $p->invoice?->invoice_number,
                'method' => $p->method,
                'status' => $p->status,
                'amount' => round((float) $p->amount, 2),
                'currency' => strtoupper((string) ($p->currency_code ?: 'INR')),
                'reference_no' => $p->reference_no,
            ];
        })->values()->all();

        $plans = Plan::query()->where('is_active', true)->orderBy('name')->get(['code', 'name'])
            ->map(fn (Plan $p) => ['code' => $p->code, 'name' => $p->name])
            ->values()
            ->all();

        return ApiResponse::success([
            'filters' => [
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
                'plan_code' => $planCode !== '' ? $planCode : null,
                'tenant_uuid' => $tenant?->uuid,
            ],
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
            'currency' => $currency,
            'summary' => [
                'collected' => $collected,
                'refunded' => $refundedTotal,
                'pending' => $pendingTotal,
                'net_collected' => $netCollected,
                'payment_count' => $payments->count(),
                'completed_count' => $completed->count(),
                'invoiced' => $invoiced,
                'invoice_paid' => $invoicePaid,
                'invoice_open' => $invoiceOpen,
                'invoice_count' => $invoicesInRange->count(),
                'mrr' => $mrrSnapshot['mrr'],
                'arr' => $mrrSnapshot['arr'],
                'arpu' => $mrrSnapshot['arpu'],
                'paying_garages' => $mrrSnapshot['paying_garages'],
                'pipeline_mrr' => $mrrSnapshot['pipeline_mrr'],
                'at_risk_mrr' => $mrrSnapshot['at_risk_mrr'],
            ],
            'by_method' => $byMethod,
            'by_plan' => $byPlan,
            'trend' => $trend,
            'lines' => $lines,
            'plans' => $plans,
            'generated_at' => now()->toIso8601String(),
        ]);
    }

    protected function parseDate(mixed $value, string $fallback): Carbon
    {
        if (is_string($value) && $value !== '') {
            try {
                return Carbon::parse($value);
            } catch (\Throwable) {
                // fall through
            }
        }

        return Carbon::parse($fallback);
    }

    /**
     * @return array{mrr: float, arr: float, arpu: float, paying_garages: int, pipeline_mrr: float, at_risk_mrr: float}
     */
    protected function mrrSnapshot(?Tenant $tenant, ?string $planCode): array
    {
        $query = Tenant::query()->with('plan');
        if ($tenant) {
            $query->where('id', $tenant->id);
        }
        if ($planCode) {
            $query->whereHas('plan', fn ($q) => $q->where('code', $planCode));
        }

        $paying = 0.0;
        $pipeline = 0.0;
        $atRisk = 0.0;
        $payingGarages = 0;

        foreach ($query->get() as $t) {
            $status = $t->status instanceof TenantStatus ? $t->status->value : (string) $t->status;
            $price = $this->monthlyPrice($t->plan);
            if (in_array($status, ['active', 'past_due'], true)) {
                $paying += $price;
                $payingGarages++;
                if ($status === 'past_due') {
                    $atRisk += $price;
                }
            } elseif ($status === 'trial') {
                $pipeline += $price;
            }
        }

        $mrr = round($paying, 2);

        return [
            'mrr' => $mrr,
            'arr' => round($mrr * 12, 2),
            'arpu' => $payingGarages > 0 ? round($mrr / $payingGarages, 2) : 0.0,
            'paying_garages' => $payingGarages,
            'pipeline_mrr' => round($pipeline, 2),
            'at_risk_mrr' => round($atRisk, 2),
        ];
    }

    /**
     * @return list<array{period: string, label: string, collected: float, refunded: float, net: float, count: int}>
     */
    protected function collectionTrend(Carbon $from, Carbon $to, ?int $tenantId, ?string $planCode): array
    {
        $cursor = $from->copy()->startOfMonth();
        $end = $to->copy()->startOfMonth();
        $buckets = [];

        while ($cursor->lte($end)) {
            $key = $cursor->format('Y-m');
            $buckets[$key] = [
                'period' => $key,
                'label' => $cursor->format('M Y'),
                'collected' => 0.0,
                'refunded' => 0.0,
                'net' => 0.0,
                'count' => 0,
            ];
            $cursor->addMonth();
        }

        $q = SubscriptionPayment::query()
            ->with('tenant.plan')
            ->whereBetween('paid_at', [$from, $to]);
        if ($tenantId) {
            $q->where('tenant_id', $tenantId);
        }
        if ($planCode) {
            $q->whereHas('tenant.plan', fn ($p) => $p->where('code', $planCode));
        }

        foreach ($q->get() as $p) {
            if (! $p->paid_at) {
                continue;
            }
            $key = $p->paid_at->format('Y-m');
            if (! isset($buckets[$key])) {
                continue;
            }
            $amount = (float) $p->amount;
            if ($p->status === SubscriptionPayment::STATUS_COMPLETED) {
                $buckets[$key]['collected'] += $amount;
                $buckets[$key]['count']++;
            } elseif ($p->status === SubscriptionPayment::STATUS_REFUNDED) {
                $buckets[$key]['refunded'] += $amount;
            }
        }

        return array_values(array_map(function (array $b) {
            $b['collected'] = round($b['collected'], 2);
            $b['refunded'] = round($b['refunded'], 2);
            $b['net'] = round($b['collected'] - $b['refunded'], 2);

            return $b;
        }, $buckets));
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

    protected function resolveTenantFilter(Request $request): ?Tenant
    {
        $uuid = $request->query('tenant_uuid');
        if (! is_string($uuid) || $uuid === '') {
            return null;
        }

        return Tenant::query()->where('uuid', $uuid)->first();
    }
}
