<?php

namespace App\Http\Controllers\Api\V1\Staff\Billing;

use App\Domain\Billing\Models\Expense;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Organization\Models\Branch;
use App\Domain\Organization\Services\BranchContext;
use App\Domain\Organization\Services\NumberSeriesService;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ExpenseController extends Controller
{
    private const CATEGORIES = [
        'rent', 'utilities', 'salaries', 'fuel', 'maintenance',
        'office', 'marketing', 'travel', 'insurance', 'other',
    ];

    private const METHODS = ['cash', 'card', 'upi', 'bank', 'cheque'];

    private const STATUSES = ['draft', 'recorded', 'void'];

    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $category = is_string($request->query('category')) ? trim($request->query('category')) : '';
        $branchUuid = is_string($request->query('branch_uuid')) ? trim($request->query('branch_uuid')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $dateFrom = is_string($request->query('date_from')) ? trim($request->query('date_from')) : '';
        $dateTo = is_string($request->query('date_to')) ? trim($request->query('date_to')) : '';

        $query = Expense::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with([
                'branch' => fn ($q) => $q->withoutGlobalScopes(),
                'recordedBy' => fn ($q) => $q->withoutGlobalScopes(),
            ])
            ->orderByDesc('expense_date')
            ->orderByDesc('id');

        if ($branchId = app(BranchContext::class)->id()) {
            $query->where('branch_id', $branchId);
        } elseif ($branchUuid !== '') {
            $branch = $this->findBranch($branchUuid, $tenantId);
            if ($branch) {
                $query->where('branch_id', $branch->id);
            } else {
                $query->whereRaw('1 = 0');
            }
        }

        if ($status !== '' && in_array($status, self::STATUSES, true)) {
            $query->where('status', $status);
        }

        if ($category !== '' && in_array($category, self::CATEGORIES, true)) {
            $query->where('category', $category);
        }

        if ($dateFrom !== '') {
            $query->whereDate('expense_date', '>=', $dateFrom);
        }
        if ($dateTo !== '') {
            $query->whereDate('expense_date', '<=', $dateTo);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($term) {
                $q->where('expense_number', 'like', $term)
                    ->orWhere('title', 'like', $term)
                    ->orWhere('vendor_name', 'like', $term)
                    ->orWhere('reference_no', 'like', $term)
                    ->orWhere('notes', 'like', $term);
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $base = Expense::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        if ($branchId = app(BranchContext::class)->id()) {
            $base->where('branch_id', $branchId);
        } elseif ($branchUuid !== '') {
            $branch = $this->findBranch($branchUuid, $tenantId);
            if ($branch) {
                $base->where('branch_id', $branch->id);
            }
        }
        if ($dateFrom !== '') {
            $base->whereDate('expense_date', '>=', $dateFrom);
        }
        if ($dateTo !== '') {
            $base->whereDate('expense_date', '<=', $dateTo);
        }

        $activeBase = (clone $base)->where('status', '!=', 'void');
        $monthStart = now()->startOfMonth()->toDateString();
        $summary = [
            'total' => (clone $base)->count(),
            'draft' => (clone $base)->where('status', 'draft')->count(),
            'recorded' => (clone $base)->where('status', 'recorded')->count(),
            'voided' => (clone $base)->where('status', 'void')->count(),
            'open_value' => (float) (clone $activeBase)->sum('total'),
            'paid_this_month' => (float) (clone $activeBase)
                ->where('status', 'recorded')
                ->whereDate('expense_date', '>=', $monthStart)
                ->sum('total'),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (Expense $e) => $this->transform($e))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'status' => $status !== '' ? $status : null,
                    'category' => $category !== '' ? $category : null,
                    'branch_uuid' => $branchUuid !== '' ? $branchUuid : null,
                    'q' => $search !== '' ? $search : null,
                    'date_from' => $dateFrom !== '' ? $dateFrom : null,
                    'date_to' => $dateTo !== '' ? $dateTo : null,
                ],
            ]
        );
    }

    public function show(string $uuid, TenantContext $ctx): JsonResponse
    {
        $expense = $this->findExpense($uuid, (int) $ctx->id());
        if (! $expense) {
            return ApiResponse::error('Expense not found.', 'NOT_FOUND', 404);
        }

        return ApiResponse::success($this->transform($expense));
    }

    public function store(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $data = $this->validated($request);

        $branch = $this->findBranch($data['branch_uuid'], $tenantId);
        if (! $branch) {
            return ApiResponse::error('Branch not found.', 'NOT_FOUND', 404);
        }

        /** @var StaffUser|null $actor */
        $actor = $request->user();

        $amount = round((float) $data['amount'], 2);
        $tax = round((float) ($data['tax_amount'] ?? 0), 2);
        $status = $data['status'] ?? 'recorded';

        $expense = Expense::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'branch_id' => $branch->id,
            'expense_number' => app(NumberSeriesService::class)->allocate($tenantId, $branch->id, 'expense'),
            'expense_date' => $data['expense_date'],
            'category' => $data['category'],
            'title' => $data['title'],
            'vendor_name' => $data['vendor_name'] ?? null,
            'payment_method' => $data['payment_method'] ?? 'cash',
            'status' => $status,
            'amount' => $amount,
            'tax_amount' => $tax,
            'total' => round($amount + $tax, 2),
            'reference_no' => $data['reference_no'] ?? null,
            'notes' => $data['notes'] ?? null,
            'recorded_by_staff_user_id' => $actor?->id,
        ]);

        $expense->load([
            'branch' => fn ($q) => $q->withoutGlobalScopes(),
            'recordedBy' => fn ($q) => $q->withoutGlobalScopes(),
        ]);

        return ApiResponse::success($this->transform($expense), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $expense = $this->findExpense($uuid, $tenantId);
        if (! $expense) {
            return ApiResponse::error('Expense not found.', 'NOT_FOUND', 404);
        }
        if ($expense->status === 'void') {
            return ApiResponse::error('Voided expenses cannot be edited.', 'NOT_EDITABLE', 422);
        }

        $data = $this->validated($request, true);

        if (isset($data['branch_uuid'])) {
            $branch = $this->findBranch($data['branch_uuid'], $tenantId);
            if (! $branch) {
                return ApiResponse::error('Branch not found.', 'NOT_FOUND', 404);
            }
            $expense->branch_id = $branch->id;
        }

        foreach (['expense_date', 'category', 'title', 'payment_method', 'status'] as $field) {
            if (array_key_exists($field, $data)) {
                $expense->{$field} = $data[$field];
            }
        }
        foreach (['vendor_name', 'reference_no', 'notes'] as $field) {
            if (array_key_exists($field, $data)) {
                $expense->{$field} = $data[$field];
            }
        }

        if (array_key_exists('amount', $data) || array_key_exists('tax_amount', $data)) {
            $amount = array_key_exists('amount', $data) ? round((float) $data['amount'], 2) : (float) $expense->amount;
            $tax = array_key_exists('tax_amount', $data) ? round((float) $data['tax_amount'], 2) : (float) $expense->tax_amount;
            $expense->amount = $amount;
            $expense->tax_amount = $tax;
            $expense->total = round($amount + $tax, 2);
        }

        if ($expense->status === 'void') {
            return ApiResponse::error('Use void action to void an expense.', 'INVALID_STATUS', 422);
        }

        $expense->save();
        $expense->load([
            'branch' => fn ($q) => $q->withoutGlobalScopes(),
            'recordedBy' => fn ($q) => $q->withoutGlobalScopes(),
        ]);

        return ApiResponse::success($this->transform($expense));
    }

    public function voidExpense(string $uuid, TenantContext $ctx): JsonResponse
    {
        $expense = $this->findExpense($uuid, (int) $ctx->id());
        if (! $expense) {
            return ApiResponse::error('Expense not found.', 'NOT_FOUND', 404);
        }
        if ($expense->status === 'void') {
            return ApiResponse::error('Expense is already voided.', 'ALREADY_VOID', 422);
        }

        $expense->status = 'void';
        $expense->save();
        $expense->load([
            'branch' => fn ($q) => $q->withoutGlobalScopes(),
            'recordedBy' => fn ($q) => $q->withoutGlobalScopes(),
        ]);

        return ApiResponse::success($this->transform($expense));
    }

    public function destroy(string $uuid, TenantContext $ctx): JsonResponse
    {
        $expense = $this->findExpense($uuid, (int) $ctx->id());
        if (! $expense) {
            return ApiResponse::error('Expense not found.', 'NOT_FOUND', 404);
        }
        if ($expense->status !== 'draft') {
            return ApiResponse::error('Only draft expenses can be deleted. Void recorded ones instead.', 'NOT_DELETABLE', 422);
        }

        $expense->delete();

        return ApiResponse::success(['deleted' => true]);
    }

    protected function validated(Request $request, bool $partial = false): array
    {
        $req = $partial ? 'sometimes' : 'required';

        return $request->validate([
            'branch_uuid' => [$req, 'uuid'],
            'expense_date' => [$req, 'date'],
            'category' => [$req, Rule::in(self::CATEGORIES)],
            'title' => [$req, 'string', 'max:200'],
            'vendor_name' => ['nullable', 'string', 'max:200'],
            'payment_method' => [$partial ? 'sometimes' : 'nullable', Rule::in(self::METHODS)],
            'status' => ['sometimes', Rule::in(['draft', 'recorded'])],
            'amount' => [$req, 'numeric', 'min:0.01'],
            'tax_amount' => ['nullable', 'numeric', 'min:0'],
            'reference_no' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:5000'],
        ]);
    }

    protected function findExpense(string $uuid, int $tenantId): ?Expense
    {
        return Expense::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->with([
                'branch' => fn ($q) => $q->withoutGlobalScopes(),
                'recordedBy' => fn ($q) => $q->withoutGlobalScopes(),
            ])
            ->first();
    }

    protected function findBranch(string $uuid, int $tenantId): ?Branch
    {
        return Branch::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->first();
    }

    protected function transform(Expense $e): array
    {
        return [
            'uuid' => $e->uuid,
            'expense_number' => $e->expense_number,
            'expense_date' => $e->expense_date?->toDateString(),
            'category' => $e->category,
            'title' => $e->title,
            'vendor_name' => $e->vendor_name,
            'payment_method' => $e->payment_method,
            'status' => $e->status,
            'amount' => $e->amount,
            'tax_amount' => $e->tax_amount,
            'total' => $e->total,
            'reference_no' => $e->reference_no,
            'notes' => $e->notes,
            'branch' => $e->branch ? [
                'uuid' => $e->branch->uuid,
                'code' => $e->branch->code,
                'name' => $e->branch->name,
            ] : null,
            'recorded_by' => $e->recordedBy ? [
                'uuid' => $e->recordedBy->uuid,
                'name' => $e->recordedBy->name,
            ] : null,
        ];
    }
}
