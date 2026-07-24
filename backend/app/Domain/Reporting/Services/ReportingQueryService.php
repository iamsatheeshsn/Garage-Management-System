<?php

namespace App\Domain\Reporting\Services;

use App\Domain\Billing\Models\Expense;
use App\Domain\Billing\Models\Invoice;
use App\Domain\Billing\Models\Payment;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Inventory\Models\StockBalance;
use App\Domain\Inventory\Models\StockMovement;
use App\Domain\Organization\Enums\BranchStatus;
use App\Domain\Organization\Models\Branch;
use App\Domain\Scheduling\Enums\AppointmentStatus;
use App\Domain\Scheduling\Models\Appointment;
use App\Domain\WorkOrder\Enums\WorkOrderStatus;
use App\Domain\WorkOrder\Models\WorkOrder;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class ReportingQueryService
{
    /** Active shop-floor / pipeline statuses (excludes billing & terminal). */
    private const OPEN_WO_STATUSES = [
        'draft', 'checked_in', 'inspection', 'estimate_pending', 'awaiting_approval',
        'approved', 'parts_pending', 'in_progress', 'on_hold', 'qc', 'ready',
    ];

    public function dashboard(int $tenantId, ?int $branchId, ?Carbon $asOf = null): array
    {
        $asOf ??= now();
        $todayStart = $asOf->copy()->startOfDay();
        $todayEnd = $asOf->copy()->endOfDay();
        $monthStart = $asOf->copy()->startOfMonth();

        $openJobs = $this->workOrders($tenantId, $branchId)
            ->whereIn('status', self::OPEN_WO_STATUSES)
            ->count();

        $jobsByStatus = $this->workOrders($tenantId, $branchId)
            ->whereIn('status', self::OPEN_WO_STATUSES)
            ->select('status', DB::raw('COUNT(*) as total'))
            ->groupBy('status')
            ->get()
            ->mapWithKeys(function ($row) {
                $status = $row->status instanceof WorkOrderStatus
                    ? $row->status->value
                    : (string) $row->status;

                return [$status => (int) $row->total];
            })
            ->all();

        $appointmentsToday = $this->appointments($tenantId, $branchId)
            ->whereBetween('scheduled_start', [$todayStart, $todayEnd])
            ->whereNotIn('status', [AppointmentStatus::Cancelled->value])
            ->count();

        $revenueToday = (float) $this->payments($tenantId, $branchId)
            ->whereIn('status', ['recorded', 'completed'])
            ->whereBetween('paid_at', [$todayStart, $todayEnd])
            ->sum('amount');

        $revenueMonth = (float) $this->payments($tenantId, $branchId)
            ->whereIn('status', ['recorded', 'completed'])
            ->whereBetween('paid_at', [$monthStart, $todayEnd])
            ->sum('amount');

        $invoicedToday = (float) $this->invoices($tenantId, $branchId)
            ->whereNotIn('status', ['void', 'draft'])
            ->whereBetween('invoice_date', [$todayStart->toDateString(), $todayEnd->toDateString()])
            ->sum('total');

        $receivables = (float) $this->invoices($tenantId, $branchId)
            ->where('amount_due', '>', 0)
            ->whereNotIn('status', ['void', 'draft', 'cancelled'])
            ->sum('amount_due');

        $lowStock = $this->lowStockAlerts($tenantId, $branchId, 8);
        $agingSummary = $this->agingBuckets($tenantId, $branchId);

        $byBranch = null;
        if ($branchId === null) {
            $byBranch = $this->branchRollup($tenantId, $todayStart, $todayEnd);
        }

        return [
            'as_of' => $asOf->toIso8601String(),
            'scope' => $branchId === null ? 'tenant' : 'branch',
            'kpis' => [
                'open_jobs' => $openJobs,
                'appointments_today' => $appointmentsToday,
                'revenue_today' => round($revenueToday, 2),
                'revenue_mtd' => round($revenueMonth, 2),
                'invoiced_today' => round($invoicedToday, 2),
                'receivables' => round($receivables, 2),
                'low_stock_alerts' => count($this->lowStockAlerts($tenantId, $branchId)),
                'overdue_jobs' => $agingSummary['overdue'],
            ],
            'jobs_by_status' => $jobsByStatus,
            'aging_buckets' => $agingSummary['buckets'],
            'low_stock' => $lowStock,
            'branches' => $byBranch,
            'recent_work_orders' => $this->recentWorkOrders($tenantId, $branchId, 8),
            'todays_appointments' => $this->todaysAppointments($tenantId, $branchId, $todayStart, $todayEnd, 8),
            'recent_invoices' => $this->recentInvoices($tenantId, $branchId, 5),
        ];
    }

    public function workOrderAging(int $tenantId, ?int $branchId, int $limit = 100): array
    {
        $summary = $this->agingBuckets($tenantId, $branchId);
        $rows = $this->workOrders($tenantId, $branchId)
            ->whereIn('status', self::OPEN_WO_STATUSES)
            ->with(['customer:id,display_name', 'vehicle:id,plate_no', 'branch:id,uuid,code,name'])
            ->orderByRaw('COALESCE(checked_in_at, created_at) ASC')
            ->limit($limit)
            ->get()
            ->map(fn (WorkOrder $wo) => $this->transformAgingRow($wo))
            ->values()
            ->all();

        $byAdvisor = $this->advisorProductivity($tenantId, $branchId);

        return [
            'summary' => $summary,
            'rows' => $rows,
            'advisor_productivity' => $byAdvisor,
        ];
    }

    public function sales(
        int $tenantId,
        ?int $branchId,
        Carbon $from,
        Carbon $to,
        ?int $advisorStaffUserId = null
    ): array {
        $q = $this->invoices($tenantId, $branchId)
            ->whereNotIn('status', ['void', 'draft'])
            ->whereBetween('invoice_date', [$from->toDateString(), $to->toDateString()])
            ->with(['customer:id,display_name', 'branch:id,uuid,code,name']);

        if ($advisorStaffUserId !== null) {
            $q->whereIn('work_order_id', function ($sub) use ($tenantId, $advisorStaffUserId) {
                $sub->select('id')
                    ->from('work_orders')
                    ->where('tenant_id', $tenantId)
                    ->where('advisor_staff_user_id', $advisorStaffUserId);
            });
        }

        $invoices = $q->orderByDesc('invoice_date')->orderByDesc('id')->limit(500)->get();

        $rows = $invoices->map(function (Invoice $inv) {
            $wo = $inv->work_order_id
                ? WorkOrder::query()->withoutGlobalScopes()->find($inv->work_order_id, ['id', 'uuid', 'wo_number', 'advisor_staff_user_id'])
                : null;
            $advisor = $wo?->advisor_staff_user_id
                ? StaffUser::query()->find($wo->advisor_staff_user_id, ['id', 'uuid', 'name'])
                : null;

            return [
                'uuid' => $inv->uuid,
                'invoice_number' => $inv->invoice_number,
                'invoice_date' => optional($inv->invoice_date)?->toDateString(),
                'status' => $inv->status,
                'subtotal' => (float) $inv->subtotal,
                'tax_amount' => (float) $inv->tax_amount,
                'total' => (float) $inv->total,
                'amount_paid' => (float) $inv->amount_paid,
                'amount_due' => (float) $inv->amount_due,
                'customer' => $inv->customer?->display_name,
                'branch' => $inv->branch ? [
                    'uuid' => $inv->branch->uuid,
                    'code' => $inv->branch->code,
                    'name' => $inv->branch->name,
                ] : null,
                'work_order' => $wo ? [
                    'uuid' => $wo->uuid,
                    'wo_number' => $wo->wo_number,
                ] : null,
                'advisor' => $advisor ? [
                    'uuid' => $advisor->uuid,
                    'name' => $advisor->name,
                ] : null,
            ];
        })->values()->all();

        $totals = [
            'invoice_count' => count($rows),
            'subtotal' => round(array_sum(array_column($rows, 'subtotal')), 2),
            'tax_amount' => round(array_sum(array_column($rows, 'tax_amount')), 2),
            'total' => round(array_sum(array_column($rows, 'total')), 2),
            'amount_paid' => round(array_sum(array_column($rows, 'amount_paid')), 2),
            'amount_due' => round(array_sum(array_column($rows, 'amount_due')), 2),
        ];

        $byBranch = collect($rows)
            ->groupBy(fn ($r) => $r['branch']['code'] ?? '—')
            ->map(fn (Collection $g, string $code) => [
                'branch_code' => $code,
                'invoice_count' => $g->count(),
                'total' => round($g->sum('total'), 2),
            ])
            ->values()
            ->all();

        $byAdvisor = collect($rows)
            ->groupBy(fn ($r) => $r['advisor']['name'] ?? 'Unassigned')
            ->map(fn (Collection $g, string $name) => [
                'advisor' => $name,
                'invoice_count' => $g->count(),
                'total' => round($g->sum('total'), 2),
            ])
            ->values()
            ->all();

        return [
            'from' => $from->toDateString(),
            'to' => $to->toDateString(),
            'totals' => $totals,
            'by_branch' => $byBranch,
            'by_advisor' => $byAdvisor,
            'rows' => $rows,
        ];
    }

    public function customers(int $tenantId, ?int $branchId, Carbon $from, Carbon $to): array
    {
        $invoices = $this->invoices($tenantId, $branchId)
            ->whereNotIn('status', ['void', 'draft'])
            ->whereBetween('invoice_date', [$from->toDateString(), $to->toDateString()])
            ->with(['customer:id,uuid,display_name,phone,email'])
            ->orderByDesc('invoice_date')
            ->orderByDesc('id')
            ->limit(2000)
            ->get();

        $openJobsByCustomer = $this->workOrders($tenantId, $branchId)
            ->whereIn('status', self::OPEN_WO_STATUSES)
            ->whereNotNull('customer_id')
            ->select('customer_id', DB::raw('COUNT(*) as open_jobs'))
            ->groupBy('customer_id')
            ->pluck('open_jobs', 'customer_id');

        $jobsInPeriod = $this->workOrders($tenantId, $branchId)
            ->whereNotNull('customer_id')
            ->whereBetween('created_at', [$from->copy()->startOfDay(), $to->copy()->endOfDay()])
            ->select('customer_id', DB::raw('COUNT(*) as jobs'))
            ->groupBy('customer_id')
            ->pluck('jobs', 'customer_id');

        $grouped = $invoices->groupBy(fn (Invoice $inv) => $inv->customer_id ?: 0);

        $rows = $grouped->map(function (Collection $g, $customerId) use ($openJobsByCustomer, $jobsInPeriod) {
            /** @var Invoice $first */
            $first = $g->first();
            $customer = $first->customer;
            $lastDate = $g->max(fn (Invoice $inv) => optional($inv->invoice_date)?->toDateString() ?? '');

            return [
                'customer' => $customer ? [
                    'uuid' => $customer->uuid,
                    'name' => $customer->display_name,
                    'phone' => $customer->phone,
                    'email' => $customer->email,
                ] : [
                    'uuid' => null,
                    'name' => 'Walk-in / unassigned',
                    'phone' => null,
                    'email' => null,
                ],
                'invoice_count' => $g->count(),
                'total' => round((float) $g->sum('total'), 2),
                'amount_paid' => round((float) $g->sum('amount_paid'), 2),
                'amount_due' => round((float) $g->sum('amount_due'), 2),
                'last_invoice_date' => $lastDate !== '' ? $lastDate : null,
                'jobs_in_period' => (int) ($jobsInPeriod[$customerId] ?? 0),
                'open_jobs' => (int) ($openJobsByCustomer[$customerId] ?? 0),
            ];
        })
            ->sortByDesc('total')
            ->values()
            ->all();

        // Include customers with open jobs but no invoices in range
        $seenIds = $grouped->keys()->map(fn ($id) => (int) $id)->all();
        foreach ($openJobsByCustomer as $customerId => $openCount) {
            if (in_array((int) $customerId, $seenIds, true)) {
                continue;
            }
            $customer = \App\Domain\Crm\Models\Customer::query()
                ->withoutGlobalScopes()
                ->find($customerId, ['id', 'uuid', 'display_name', 'phone', 'email']);
            if (! $customer) {
                continue;
            }
            $rows[] = [
                'customer' => [
                    'uuid' => $customer->uuid,
                    'name' => $customer->display_name,
                    'phone' => $customer->phone,
                    'email' => $customer->email,
                ],
                'invoice_count' => 0,
                'total' => 0.0,
                'amount_paid' => 0.0,
                'amount_due' => 0.0,
                'last_invoice_date' => null,
                'jobs_in_period' => (int) ($jobsInPeriod[$customerId] ?? 0),
                'open_jobs' => (int) $openCount,
            ];
        }

        usort($rows, fn ($a, $b) => ($b['total'] <=> $a['total']) ?: ($b['open_jobs'] <=> $a['open_jobs']));

        return [
            'from' => $from->toDateString(),
            'to' => $to->toDateString(),
            'totals' => [
                'customer_count' => count($rows),
                'invoice_count' => (int) array_sum(array_column($rows, 'invoice_count')),
                'total' => round(array_sum(array_column($rows, 'total')), 2),
                'amount_paid' => round(array_sum(array_column($rows, 'amount_paid')), 2),
                'amount_due' => round(array_sum(array_column($rows, 'amount_due')), 2),
                'open_jobs' => (int) array_sum(array_column($rows, 'open_jobs')),
            ],
            'rows' => $rows,
        ];
    }

    public function inventoryValuation(int $tenantId, ?int $branchId): array
    {
        $q = StockBalance::query()
            ->where('stock_balances.tenant_id', $tenantId)
            ->join('parts', 'parts.id', '=', 'stock_balances.part_id')
            ->leftJoin('branches', 'branches.id', '=', 'stock_balances.branch_id')
            ->whereNull('parts.deleted_at')
            ->select([
                'stock_balances.branch_id',
                'branches.uuid as branch_uuid',
                'branches.code as branch_code',
                'branches.name as branch_name',
                'parts.uuid as part_uuid',
                'parts.sku',
                'parts.name as part_name',
                'parts.min_stock',
                'stock_balances.qty_on_hand',
                'stock_balances.avg_unit_cost',
            ]);

        if ($branchId !== null) {
            $q->where('stock_balances.branch_id', $branchId);
        }

        $rows = $q->orderBy('parts.sku')->get()->map(function ($row) {
            $qty = (float) $row->qty_on_hand;
            $cost = (float) $row->avg_unit_cost;
            $value = round($qty * $cost, 2);
            $min = (float) ($row->min_stock ?? 0);

            return [
                'part_uuid' => $row->part_uuid,
                'sku' => $row->sku,
                'name' => $row->part_name,
                'branch' => $row->branch_uuid ? [
                    'uuid' => $row->branch_uuid,
                    'code' => $row->branch_code,
                    'name' => $row->branch_name,
                ] : null,
                'qty_on_hand' => $qty,
                'avg_unit_cost' => $cost,
                'valuation' => $value,
                'min_stock' => $min,
                'is_low' => $min > 0 && $qty <= $min,
            ];
        })->values()->all();

        return [
            'totals' => [
                'line_count' => count($rows),
                'qty_on_hand' => round(array_sum(array_column($rows, 'qty_on_hand')), 3),
                'valuation' => round(array_sum(array_column($rows, 'valuation')), 2),
                'low_stock_count' => count(array_filter($rows, fn ($r) => $r['is_low'])),
            ],
            'rows' => $rows,
        ];
    }

    public function inventoryMovements(
        int $tenantId,
        ?int $branchId,
        Carbon $from,
        Carbon $to,
        ?string $movementType = null,
        int $limit = 200
    ): array {
        $q = StockMovement::query()
            ->where('stock_movements.tenant_id', $tenantId)
            ->whereBetween('occurred_at', [$from->copy()->startOfDay(), $to->copy()->endOfDay()])
            ->join('parts', 'parts.id', '=', 'stock_movements.part_id')
            ->leftJoin('branches', 'branches.id', '=', 'stock_movements.branch_id')
            ->select([
                'stock_movements.uuid',
                'stock_movements.movement_type',
                'stock_movements.qty',
                'stock_movements.unit_cost',
                'stock_movements.balance_after',
                'stock_movements.occurred_at',
                'stock_movements.reason_code',
                'stock_movements.note',
                'parts.uuid as part_uuid',
                'parts.sku',
                'parts.name as part_name',
                'branches.uuid as branch_uuid',
                'branches.code as branch_code',
                'branches.name as branch_name',
            ])
            ->orderByDesc('occurred_at')
            ->limit($limit);

        if ($branchId !== null) {
            $q->where('stock_movements.branch_id', $branchId);
        }
        if ($movementType) {
            $q->where('stock_movements.movement_type', $movementType);
        }

        $rows = $q->get()->map(fn ($row) => [
            'uuid' => $row->uuid,
            'movement_type' => $row->movement_type,
            'qty' => (float) $row->qty,
            'unit_cost' => (float) $row->unit_cost,
            'balance_after' => (float) $row->balance_after,
            'occurred_at' => optional($row->occurred_at)?->toIso8601String(),
            'reason_code' => $row->reason_code,
            'note' => $row->note,
            'part' => [
                'uuid' => $row->part_uuid,
                'sku' => $row->sku,
                'name' => $row->part_name,
            ],
            'branch' => $row->branch_uuid ? [
                'uuid' => $row->branch_uuid,
                'code' => $row->branch_code,
                'name' => $row->branch_name,
            ] : null,
        ])->values()->all();

        $byType = collect($rows)
            ->groupBy('movement_type')
            ->map(fn (Collection $g, string $type) => [
                'movement_type' => $type,
                'count' => $g->count(),
                'qty_net' => round($g->sum('qty'), 3),
            ])
            ->values()
            ->all();

        return [
            'from' => $from->toDateString(),
            'to' => $to->toDateString(),
            'by_type' => $byType,
            'rows' => $rows,
        ];
    }

    public function profitAndLoss(int $tenantId, ?int $branchId, Carbon $from, Carbon $to): array
    {
        $fromDate = $from->toDateString();
        $toDate = $to->toDateString();

        $invoiceBase = $this->invoices($tenantId, $branchId)
            ->whereNotIn('status', ['void', 'draft'])
            ->whereBetween('invoice_date', [$fromDate, $toDate]);

        $revenueGross = (float) (clone $invoiceBase)->sum('subtotal');
        $discounts = (float) (clone $invoiceBase)->sum('discount_amount');
        $taxCollected = (float) (clone $invoiceBase)->sum('tax_amount');
        $revenueTotal = (float) (clone $invoiceBase)->sum('total');
        $amountPaid = (float) (clone $invoiceBase)->sum('amount_paid');
        $amountDue = (float) (clone $invoiceBase)->sum('amount_due');
        $invoiceCount = (int) (clone $invoiceBase)->count();

        $netSales = round($revenueGross - $discounts, 2);

        $expenseBase = Expense::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('status', 'recorded')
            ->whereBetween('expense_date', [$fromDate, $toDate]);
        if ($branchId !== null) {
            $expenseBase->where('branch_id', $branchId);
        }

        $expenseTotal = (float) (clone $expenseBase)->sum('total');
        $expenseCount = (int) (clone $expenseBase)->count();

        $expensesByCategory = (clone $expenseBase)
            ->select('category', DB::raw('COUNT(*) as count'), DB::raw('SUM(total) as total'))
            ->groupBy('category')
            ->orderByDesc('total')
            ->get()
            ->map(fn ($row) => [
                'category' => (string) ($row->category ?: 'other'),
                'count' => (int) $row->count,
                'total' => round((float) $row->total, 2),
            ])
            ->values()
            ->all();

        $netProfit = round($netSales - $expenseTotal, 2);
        $marginPct = $netSales > 0 ? round(($netProfit / $netSales) * 100, 2) : null;

        // Prior period of equal length for comparison
        $days = max(1, $from->diffInDays($to) + 1);
        $prevTo = $from->copy()->subDay()->endOfDay();
        $prevFrom = $prevTo->copy()->subDays($days - 1)->startOfDay();

        $prevInvoice = $this->invoices($tenantId, $branchId)
            ->whereNotIn('status', ['void', 'draft'])
            ->whereBetween('invoice_date', [$prevFrom->toDateString(), $prevTo->toDateString()]);
        $prevNetSales = round(
            (float) (clone $prevInvoice)->sum('subtotal') - (float) (clone $prevInvoice)->sum('discount_amount'),
            2
        );
        $prevExpenseQ = Expense::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('status', 'recorded')
            ->whereBetween('expense_date', [$prevFrom->toDateString(), $prevTo->toDateString()]);
        if ($branchId !== null) {
            $prevExpenseQ->where('branch_id', $branchId);
        }
        $prevExpenses = (float) $prevExpenseQ->sum('total');
        $prevNetProfit = round($prevNetSales - $prevExpenses, 2);

        // Monthly trend within range
        $periodExprInvoice = $this->yearMonthExpr('invoice_date');
        $periodExprExpense = $this->yearMonthExpr('expense_date');

        $invoiceMonths = $this->invoices($tenantId, $branchId)
            ->whereNotIn('status', ['void', 'draft'])
            ->whereBetween('invoice_date', [$fromDate, $toDate])
            ->select(
                DB::raw("{$periodExprInvoice} as period"),
                DB::raw('SUM(subtotal - discount_amount) as net_sales'),
                DB::raw('SUM(total) as revenue_total'),
                DB::raw('COUNT(*) as invoice_count')
            )
            ->groupBy('period')
            ->orderBy('period')
            ->get()
            ->keyBy('period');

        $expenseMonthsQ = Expense::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('status', 'recorded')
            ->whereBetween('expense_date', [$fromDate, $toDate]);
        if ($branchId !== null) {
            $expenseMonthsQ->where('branch_id', $branchId);
        }
        $expenseMonths = $expenseMonthsQ
            ->select(
                DB::raw("{$periodExprExpense} as period"),
                DB::raw('SUM(total) as expenses'),
                DB::raw('COUNT(*) as expense_count')
            )
            ->groupBy('period')
            ->orderBy('period')
            ->get()
            ->keyBy('period');

        $periods = collect($invoiceMonths->keys())->merge($expenseMonths->keys())->unique()->sort()->values();
        $trend = $periods->map(function (string $period) use ($invoiceMonths, $expenseMonths) {
            $sales = (float) ($invoiceMonths[$period]->net_sales ?? 0);
            $expenses = (float) ($expenseMonths[$period]->expenses ?? 0);

            return [
                'period' => $period,
                'net_sales' => round($sales, 2),
                'expenses' => round($expenses, 2),
                'net_profit' => round($sales - $expenses, 2),
                'invoice_count' => (int) ($invoiceMonths[$period]->invoice_count ?? 0),
                'expense_count' => (int) ($expenseMonths[$period]->expense_count ?? 0),
            ];
        })->values()->all();

        $lines = [
            ['section' => 'revenue', 'label' => 'Service & shop revenue (subtotal)', 'amount' => round($revenueGross, 2)],
            ['section' => 'revenue', 'label' => 'Less: discounts given', 'amount' => round(-$discounts, 2)],
            ['section' => 'revenue', 'label' => 'Net sales', 'amount' => $netSales, 'emphasize' => true],
            ['section' => 'revenue', 'label' => 'Tax collected (memo)', 'amount' => round($taxCollected, 2), 'memo' => true],
            ['section' => 'revenue', 'label' => 'Invoice totals (incl. tax)', 'amount' => round($revenueTotal, 2), 'memo' => true],
            ['section' => 'expense', 'label' => 'Operating expenses', 'amount' => round(-$expenseTotal, 2), 'emphasize' => true],
            ['section' => 'result', 'label' => 'Net profit / (loss)', 'amount' => $netProfit, 'emphasize' => true],
        ];

        return [
            'period' => [
                'from' => $fromDate,
                'to' => $toDate,
                'previous_from' => $prevFrom->toDateString(),
                'previous_to' => $prevTo->toDateString(),
            ],
            'summary' => [
                'invoice_count' => $invoiceCount,
                'expense_count' => $expenseCount,
                'revenue_gross' => round($revenueGross, 2),
                'discounts' => round($discounts, 2),
                'net_sales' => $netSales,
                'tax_collected' => round($taxCollected, 2),
                'revenue_total' => round($revenueTotal, 2),
                'amount_paid' => round($amountPaid, 2),
                'amount_due' => round($amountDue, 2),
                'expenses' => round($expenseTotal, 2),
                'net_profit' => $netProfit,
                'margin_percent' => $marginPct,
                'previous_net_sales' => $prevNetSales,
                'previous_expenses' => round($prevExpenses, 2),
                'previous_net_profit' => $prevNetProfit,
                'net_profit_change' => round($netProfit - $prevNetProfit, 2),
            ],
            'lines' => $lines,
            'expenses_by_category' => $expensesByCategory,
            'trend' => $trend,
            'generated_at' => now()->toIso8601String(),
        ];
    }

    /**
     * @return list<list<string|int|float|null>>
     */
    public function csvRows(string $type, array $payload): array
    {
        return match ($type) {
            'sales' => $this->salesCsv($payload),
            'customers' => $this->customersCsv($payload),
            'aging' => $this->agingCsv($payload),
            'valuation' => $this->valuationCsv($payload),
            'movements' => $this->movementsCsv($payload),
            'pnl' => $this->pnlCsv($payload),
            default => [],
        };
    }

    private function workOrders(int $tenantId, ?int $branchId)
    {
        $q = WorkOrder::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        if ($branchId !== null) {
            $q->where('branch_id', $branchId);
        }

        return $q;
    }

    private function appointments(int $tenantId, ?int $branchId)
    {
        $q = Appointment::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        if ($branchId !== null) {
            $q->where('branch_id', $branchId);
        }

        return $q;
    }

    private function invoices(int $tenantId, ?int $branchId)
    {
        $q = Invoice::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        if ($branchId !== null) {
            $q->where('branch_id', $branchId);
        }

        return $q;
    }

    /** SQL expression yielding YYYY-MM for MySQL or SQLite. */
    private function yearMonthExpr(string $column): string
    {
        $driver = DB::connection()->getDriverName();
        if ($driver === 'sqlite') {
            return "strftime('%Y-%m', {$column})";
        }

        return "DATE_FORMAT({$column}, '%Y-%m')";
    }

    private function payments(int $tenantId, ?int $branchId)
    {
        $q = Payment::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        if ($branchId !== null) {
            $q->where('branch_id', $branchId);
        }

        return $q;
    }

    private function agingBuckets(int $tenantId, ?int $branchId): array
    {
        $rows = $this->workOrders($tenantId, $branchId)
            ->whereIn('status', self::OPEN_WO_STATUSES)
            ->get(['id', 'status', 'checked_in_at', 'promised_at', 'created_at']);

        $buckets = [
            '0_2' => 0,
            '3_7' => 0,
            '8_14' => 0,
            '15_plus' => 0,
        ];
        $overdue = 0;
        $now = now();

        foreach ($rows as $wo) {
            $anchor = $wo->checked_in_at ?? $wo->created_at;
            $days = (int) $anchor->diffInDays($now);
            if ($days <= 2) {
                $buckets['0_2']++;
            } elseif ($days <= 7) {
                $buckets['3_7']++;
            } elseif ($days <= 14) {
                $buckets['8_14']++;
            } else {
                $buckets['15_plus']++;
            }
            if ($wo->promised_at && $wo->promised_at->lt($now) && ! in_array($wo->status->value ?? $wo->status, [
                WorkOrderStatus::Ready->value,
                WorkOrderStatus::Invoiced->value,
                WorkOrderStatus::PartiallyPaid->value,
                WorkOrderStatus::Paid->value,
                WorkOrderStatus::Delivered->value,
            ], true)) {
                $overdue++;
            }
        }

        return ['buckets' => $buckets, 'overdue' => $overdue, 'open_total' => $rows->count()];
    }

    private function transformAgingRow(WorkOrder $wo): array
    {
        $anchor = $wo->checked_in_at ?? $wo->created_at;
        $days = (int) $anchor->diffInDays(now());
        $status = $wo->status instanceof WorkOrderStatus ? $wo->status->value : (string) $wo->status;

        return [
            'uuid' => $wo->uuid,
            'wo_number' => $wo->wo_number,
            'status' => $status,
            'priority' => $wo->priority,
            'age_days' => $days,
            'checked_in_at' => optional($wo->checked_in_at)?->toIso8601String(),
            'promised_at' => optional($wo->promised_at)?->toIso8601String(),
            'is_overdue' => $wo->promised_at && $wo->promised_at->lt(now()),
            'customer' => $wo->customer?->display_name,
            'vehicle_plate' => $wo->vehicle?->plate_no,
            'branch' => $wo->branch ? [
                'uuid' => $wo->branch->uuid,
                'code' => $wo->branch->code,
                'name' => $wo->branch->name,
            ] : null,
        ];
    }

    private function advisorProductivity(int $tenantId, ?int $branchId): array
    {
        $q = $this->workOrders($tenantId, $branchId)
            ->whereNotNull('advisor_staff_user_id')
            ->select(
                'advisor_staff_user_id',
                DB::raw('COUNT(*) as jobs_total'),
                DB::raw("SUM(CASE WHEN status IN ('closed','delivered','paid') THEN 1 ELSE 0 END) as jobs_completed"),
                DB::raw("SUM(CASE WHEN status IN ('".implode("','", self::OPEN_WO_STATUSES)."') THEN 1 ELSE 0 END) as jobs_open")
            )
            ->groupBy('advisor_staff_user_id');

        $stats = $q->get();
        $users = StaffUser::query()
            ->whereIn('id', $stats->pluck('advisor_staff_user_id'))
            ->get(['id', 'uuid', 'name'])
            ->keyBy('id');

        return $stats->map(function ($row) use ($users) {
            $user = $users->get($row->advisor_staff_user_id);

            return [
                'advisor' => $user ? ['uuid' => $user->uuid, 'name' => $user->name] : null,
                'jobs_total' => (int) $row->jobs_total,
                'jobs_open' => (int) $row->jobs_open,
                'jobs_completed' => (int) $row->jobs_completed,
            ];
        })->values()->all();
    }

    private function lowStockAlerts(int $tenantId, ?int $branchId, ?int $limit = null): array
    {
        $q = StockBalance::query()
            ->where('stock_balances.tenant_id', $tenantId)
            ->join('parts', 'parts.id', '=', 'stock_balances.part_id')
            ->leftJoin('branches', 'branches.id', '=', 'stock_balances.branch_id')
            ->whereNull('parts.deleted_at')
            ->where('parts.min_stock', '>', 0)
            ->whereColumn('stock_balances.qty_on_hand', '<=', 'parts.min_stock')
            ->select([
                'parts.uuid as part_uuid',
                'parts.sku',
                'parts.name',
                'parts.min_stock',
                'stock_balances.qty_on_hand',
                'branches.uuid as branch_uuid',
                'branches.code as branch_code',
                'branches.name as branch_name',
            ])
            ->orderBy('stock_balances.qty_on_hand');

        if ($branchId !== null) {
            $q->where('stock_balances.branch_id', $branchId);
        }
        if ($limit !== null) {
            $q->limit($limit);
        }

        return $q->get()->map(fn ($row) => [
            'part_uuid' => $row->part_uuid,
            'sku' => $row->sku,
            'name' => $row->name,
            'qty_on_hand' => (float) $row->qty_on_hand,
            'min_stock' => (float) $row->min_stock,
            'branch' => $row->branch_uuid ? [
                'uuid' => $row->branch_uuid,
                'code' => $row->branch_code,
                'name' => $row->branch_name,
            ] : null,
        ])->values()->all();
    }

    private function branchRollup(int $tenantId, Carbon $todayStart, Carbon $todayEnd): array
    {
        $branches = Branch::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('status', BranchStatus::Active->value)
            ->get(['id', 'uuid', 'code', 'name']);

        return $branches->map(function (Branch $branch) use ($tenantId, $todayStart, $todayEnd) {
            return [
                'uuid' => $branch->uuid,
                'code' => $branch->code,
                'name' => $branch->name,
                'open_jobs' => $this->workOrders($tenantId, $branch->id)
                    ->whereIn('status', self::OPEN_WO_STATUSES)
                    ->count(),
                'appointments_today' => $this->appointments($tenantId, $branch->id)
                    ->whereBetween('scheduled_start', [$todayStart, $todayEnd])
                    ->whereNotIn('status', [AppointmentStatus::Cancelled->value])
                    ->count(),
                'revenue_today' => round((float) $this->payments($tenantId, $branch->id)
                    ->whereIn('status', ['recorded', 'completed'])
                    ->whereBetween('paid_at', [$todayStart, $todayEnd])
                    ->sum('amount'), 2),
            ];
        })->values()->all();
    }

    private function recentWorkOrders(int $tenantId, ?int $branchId, int $limit): array
    {
        return $this->workOrders($tenantId, $branchId)
            ->with(['customer:id,display_name'])
            ->orderByDesc('id')
            ->limit($limit)
            ->get()
            ->map(fn (WorkOrder $wo) => [
                'uuid' => $wo->uuid,
                'wo_number' => $wo->wo_number,
                'status' => $wo->status instanceof WorkOrderStatus ? $wo->status->value : (string) $wo->status,
                'customer' => $wo->customer?->display_name,
            ])
            ->all();
    }

    private function todaysAppointments(
        int $tenantId,
        ?int $branchId,
        Carbon $start,
        Carbon $end,
        int $limit
    ): array {
        return $this->appointments($tenantId, $branchId)
            ->whereBetween('scheduled_start', [$start, $end])
            ->whereNotIn('status', [AppointmentStatus::Cancelled->value])
            ->with(['customer:id,display_name'])
            ->orderBy('scheduled_start')
            ->limit($limit)
            ->get()
            ->map(fn (Appointment $a) => [
                'uuid' => $a->uuid,
                'scheduled_start' => optional($a->scheduled_start)?->toIso8601String(),
                'status' => $a->status instanceof AppointmentStatus ? $a->status->value : (string) $a->status,
                'customer' => $a->customer?->display_name,
            ])
            ->all();
    }

    private function recentInvoices(int $tenantId, ?int $branchId, int $limit): array
    {
        return $this->invoices($tenantId, $branchId)
            ->orderByDesc('id')
            ->limit($limit)
            ->get()
            ->map(fn (Invoice $inv) => [
                'uuid' => $inv->uuid,
                'invoice_number' => $inv->invoice_number,
                'status' => $inv->status,
                'total' => (float) $inv->total,
                'amount_due' => (float) $inv->amount_due,
                'invoice_date' => optional($inv->invoice_date)?->toDateString(),
            ])
            ->all();
    }

    private function salesCsv(array $payload): array
    {
        $header = ['invoice_number', 'invoice_date', 'status', 'customer', 'branch', 'advisor', 'total', 'amount_paid', 'amount_due'];
        $rows = [$header];
        foreach ($payload['rows'] ?? [] as $r) {
            $rows[] = [
                $r['invoice_number'] ?? '',
                $r['invoice_date'] ?? '',
                $r['status'] ?? '',
                $r['customer'] ?? '',
                $r['branch']['code'] ?? '',
                $r['advisor']['name'] ?? '',
                $r['total'] ?? 0,
                $r['amount_paid'] ?? 0,
                $r['amount_due'] ?? 0,
            ];
        }

        return $rows;
    }

    private function customersCsv(array $payload): array
    {
        $header = [
            'customer', 'phone', 'email', 'invoice_count', 'total', 'amount_paid', 'amount_due',
            'last_invoice_date', 'jobs_in_period', 'open_jobs',
        ];
        $rows = [$header];
        foreach ($payload['rows'] ?? [] as $r) {
            $rows[] = [
                $r['customer']['name'] ?? '',
                $r['customer']['phone'] ?? '',
                $r['customer']['email'] ?? '',
                $r['invoice_count'] ?? 0,
                $r['total'] ?? 0,
                $r['amount_paid'] ?? 0,
                $r['amount_due'] ?? 0,
                $r['last_invoice_date'] ?? '',
                $r['jobs_in_period'] ?? 0,
                $r['open_jobs'] ?? 0,
            ];
        }

        return $rows;
    }

    private function agingCsv(array $payload): array
    {
        $header = ['wo_number', 'status', 'age_days', 'customer', 'vehicle_plate', 'branch', 'promised_at', 'is_overdue'];
        $rows = [$header];
        foreach ($payload['rows'] ?? [] as $r) {
            $rows[] = [
                $r['wo_number'] ?? '',
                $r['status'] ?? '',
                $r['age_days'] ?? 0,
                $r['customer'] ?? '',
                $r['vehicle_plate'] ?? '',
                $r['branch']['code'] ?? '',
                $r['promised_at'] ?? '',
                ! empty($r['is_overdue']) ? 'yes' : 'no',
            ];
        }

        return $rows;
    }

    private function valuationCsv(array $payload): array
    {
        $header = ['sku', 'name', 'branch', 'qty_on_hand', 'avg_unit_cost', 'valuation', 'min_stock', 'is_low'];
        $rows = [$header];
        foreach ($payload['rows'] ?? [] as $r) {
            $rows[] = [
                $r['sku'] ?? '',
                $r['name'] ?? '',
                $r['branch']['code'] ?? '',
                $r['qty_on_hand'] ?? 0,
                $r['avg_unit_cost'] ?? 0,
                $r['valuation'] ?? 0,
                $r['min_stock'] ?? 0,
                ! empty($r['is_low']) ? 'yes' : 'no',
            ];
        }

        return $rows;
    }

    private function movementsCsv(array $payload): array
    {
        $header = ['occurred_at', 'movement_type', 'sku', 'part_name', 'branch', 'qty', 'unit_cost', 'balance_after'];
        $rows = [$header];
        foreach ($payload['rows'] ?? [] as $r) {
            $rows[] = [
                $r['occurred_at'] ?? '',
                $r['movement_type'] ?? '',
                $r['part']['sku'] ?? '',
                $r['part']['name'] ?? '',
                $r['branch']['code'] ?? '',
                $r['qty'] ?? 0,
                $r['unit_cost'] ?? 0,
                $r['balance_after'] ?? 0,
            ];
        }

        return $rows;
    }

    private function pnlCsv(array $payload): array
    {
        $s = $payload['summary'] ?? [];
        $period = $payload['period'] ?? [];
        $rows = [
            ['Profit & Loss'],
            ['From', $period['from'] ?? ''],
            ['To', $period['to'] ?? ''],
            [],
            ['Line', 'Amount'],
        ];
        foreach ($payload['lines'] ?? [] as $line) {
            $rows[] = [$line['label'] ?? '', $line['amount'] ?? 0];
        }
        $rows[] = [];
        $rows[] = ['Expenses by category', 'Count', 'Total'];
        foreach ($payload['expenses_by_category'] ?? [] as $c) {
            $rows[] = [$c['category'] ?? '', $c['count'] ?? 0, $c['total'] ?? 0];
        }
        $rows[] = [];
        $rows[] = ['Monthly trend', 'Net sales', 'Expenses', 'Net profit'];
        foreach ($payload['trend'] ?? [] as $t) {
            $rows[] = [$t['period'] ?? '', $t['net_sales'] ?? 0, $t['expenses'] ?? 0, $t['net_profit'] ?? 0];
        }
        $rows[] = [];
        $rows[] = ['KPI', 'Value'];
        $rows[] = ['Invoice count', $s['invoice_count'] ?? 0];
        $rows[] = ['Expense count', $s['expense_count'] ?? 0];
        $rows[] = ['Margin %', $s['margin_percent'] ?? ''];
        $rows[] = ['Prior period net profit', $s['previous_net_profit'] ?? 0];
        $rows[] = ['Net profit change', $s['net_profit_change'] ?? 0];

        return $rows;
    }
}
