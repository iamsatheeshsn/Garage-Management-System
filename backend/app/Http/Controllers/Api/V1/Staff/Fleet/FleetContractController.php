<?php

namespace App\Http\Controllers\Api\V1\Staff\Fleet;

use App\Domain\Fleet\Models\FleetAccount;
use App\Domain\Fleet\Models\FleetContract;
use App\Domain\Organization\Models\Branch;
use App\Domain\Organization\Services\NumberSeriesService;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class FleetContractController extends Controller
{
    private const STATUSES = ['draft', 'active', 'expired', 'cancelled'];

    private const BILLING_CYCLES = ['monthly', 'quarterly', 'yearly', 'per_job'];

    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $billingCycle = is_string($request->query('billing_cycle')) ? trim($request->query('billing_cycle')) : '';
        $accountUuid = is_string($request->query('fleet_account_uuid')) ? trim($request->query('fleet_account_uuid')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';

        $this->syncExpired($tenantId);

        $query = FleetContract::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with([
                'fleetAccount' => fn ($q) => $q->withoutGlobalScopes()->with([
                    'customer' => fn ($cq) => $cq->withoutGlobalScopes(),
                ]),
            ])
            ->orderByDesc('start_date')
            ->orderByDesc('id');

        if ($status !== '' && in_array($status, self::STATUSES, true)) {
            $query->where('status', $status);
        }

        if ($billingCycle !== '' && in_array($billingCycle, self::BILLING_CYCLES, true)) {
            $query->where('billing_cycle', $billingCycle);
        }

        if ($accountUuid !== '') {
            $accountId = FleetAccount::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('uuid', $accountUuid)
                ->value('id');
            if ($accountId) {
                $query->where('fleet_account_id', $accountId);
            } else {
                $query->whereRaw('1 = 0');
            }
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($term, $tenantId) {
                $q->where('contract_number', 'like', $term)
                    ->orWhere('title', 'like', $term)
                    ->orWhere('coverage_summary', 'like', $term)
                    ->orWhere('notes', 'like', $term)
                    ->orWhereHas('fleetAccount', function ($aq) use ($term, $tenantId) {
                        $aq->withoutGlobalScopes()
                            ->where('tenant_id', $tenantId)
                            ->where(function ($inner) use ($term) {
                                $inner->where('account_code', 'like', $term)
                                    ->orWhereHas('customer', function ($cq) use ($term, $tenantId) {
                                        $cq->withoutGlobalScopes()
                                            ->where('tenant_id', $tenantId)
                                            ->where('display_name', 'like', $term);
                                    });
                            });
                    });
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $base = FleetContract::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        $summary = [
            'total' => (clone $base)->count(),
            'draft' => (clone $base)->where('status', 'draft')->count(),
            'active' => (clone $base)->where('status', 'active')->count(),
            'expired' => (clone $base)->where('status', 'expired')->count(),
            'cancelled' => (clone $base)->where('status', 'cancelled')->count(),
            'open_value' => (float) (clone $base)->where('status', 'active')->sum('contract_value'),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (FleetContract $c) => $this->transform($c))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'status' => $status !== '' ? $status : null,
                    'billing_cycle' => $billingCycle !== '' ? $billingCycle : null,
                    'fleet_account_uuid' => $accountUuid !== '' ? $accountUuid : null,
                    'q' => $search !== '' ? $search : null,
                ],
            ]
        );
    }

    public function show(string $uuid, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $this->syncExpired($tenantId);
        $contract = $this->find($uuid, $tenantId);
        if (! $contract) {
            return ApiResponse::error('Fleet contract not found.', 'NOT_FOUND', 404);
        }

        return ApiResponse::success($this->transform($contract));
    }

    public function store(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $data = $request->validate([
            'fleet_account_uuid' => ['required', 'uuid'],
            'contract_number' => [
                'nullable', 'string', 'max:40',
                Rule::unique('fleet_contracts', 'contract_number')->where(fn ($q) => $q->where('tenant_id', $tenantId)->whereNull('deleted_at')),
            ],
            'title' => ['required', 'string', 'max:200'],
            'status' => ['sometimes', Rule::in(self::STATUSES)],
            'start_date' => ['required', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:start_date'],
            'signed_on' => ['nullable', 'date'],
            'contract_value' => ['nullable', 'numeric', 'min:0'],
            'billing_cycle' => ['sometimes', Rule::in(self::BILLING_CYCLES)],
            'payment_terms_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'vehicle_limit' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'auto_renew' => ['sometimes', 'boolean'],
            'coverage_summary' => ['nullable', 'string', 'max:5000'],
            'notes' => ['nullable', 'string', 'max:5000'],
        ]);

        $account = FleetAccount::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $data['fleet_account_uuid'])
            ->first();
        if (! $account) {
            return ApiResponse::error('Fleet account not found.', 'NOT_FOUND', 404);
        }

        $status = $data['status'] ?? 'draft';
        if ($status === 'active' && empty($data['signed_on'])) {
            $data['signed_on'] = now()->toDateString();
        }

        $contract = DB::transaction(function () use ($data, $tenantId, $account, $status) {
            $number = ! empty($data['contract_number'])
                ? strtoupper(trim($data['contract_number']))
                : app(NumberSeriesService::class)->allocate($tenantId, $this->defaultBranchId($tenantId), 'fleet_contract');

            return FleetContract::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenantId,
                'fleet_account_id' => $account->id,
                'contract_number' => $number,
                'title' => $data['title'],
                'status' => $status,
                'start_date' => $data['start_date'],
                'end_date' => $data['end_date'] ?? null,
                'signed_on' => $data['signed_on'] ?? null,
                'contract_value' => isset($data['contract_value']) ? round((float) $data['contract_value'], 2) : 0,
                'billing_cycle' => $data['billing_cycle'] ?? 'monthly',
                'payment_terms_days' => $data['payment_terms_days'] ?? 30,
                'vehicle_limit' => $data['vehicle_limit'] ?? null,
                'auto_renew' => (bool) ($data['auto_renew'] ?? false),
                'coverage_summary' => $data['coverage_summary'] ?? null,
                'notes' => $data['notes'] ?? null,
            ]);
        });

        return ApiResponse::success($this->transform($this->find($contract->uuid, $tenantId)), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $contract = $this->find($uuid, $tenantId);
        if (! $contract) {
            return ApiResponse::error('Fleet contract not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'fleet_account_uuid' => ['sometimes', 'uuid'],
            'title' => ['sometimes', 'string', 'max:200'],
            'status' => ['sometimes', Rule::in(self::STATUSES)],
            'start_date' => ['sometimes', 'date'],
            'end_date' => ['nullable', 'date'],
            'signed_on' => ['nullable', 'date'],
            'contract_value' => ['nullable', 'numeric', 'min:0'],
            'billing_cycle' => ['sometimes', Rule::in(self::BILLING_CYCLES)],
            'payment_terms_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'vehicle_limit' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'auto_renew' => ['sometimes', 'boolean'],
            'coverage_summary' => ['nullable', 'string', 'max:5000'],
            'notes' => ['nullable', 'string', 'max:5000'],
        ]);

        if (! empty($data['fleet_account_uuid'])) {
            $account = FleetAccount::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('uuid', $data['fleet_account_uuid'])
                ->first();
            if (! $account) {
                return ApiResponse::error('Fleet account not found.', 'NOT_FOUND', 404);
            }
            $contract->fleet_account_id = $account->id;
        }

        if (isset($data['title'])) {
            $contract->title = $data['title'];
        }
        if (isset($data['status'])) {
            $contract->status = $data['status'];
            if ($data['status'] === 'active' && ! $contract->signed_on && empty($data['signed_on'])) {
                $contract->signed_on = now()->toDateString();
            }
        }
        if (isset($data['start_date'])) {
            $contract->start_date = $data['start_date'];
        }
        if (array_key_exists('end_date', $data)) {
            $contract->end_date = $data['end_date'];
        }
        if (array_key_exists('signed_on', $data)) {
            $contract->signed_on = $data['signed_on'];
        }
        if (array_key_exists('contract_value', $data)) {
            $contract->contract_value = $data['contract_value'] !== null
                ? round((float) $data['contract_value'], 2)
                : 0;
        }
        if (isset($data['billing_cycle'])) {
            $contract->billing_cycle = $data['billing_cycle'];
        }
        if (array_key_exists('payment_terms_days', $data)) {
            $contract->payment_terms_days = $data['payment_terms_days'] ?? 30;
        }
        if (array_key_exists('vehicle_limit', $data)) {
            $contract->vehicle_limit = $data['vehicle_limit'];
        }
        if (array_key_exists('auto_renew', $data)) {
            $contract->auto_renew = (bool) $data['auto_renew'];
        }
        if (array_key_exists('coverage_summary', $data)) {
            $contract->coverage_summary = $data['coverage_summary'];
        }
        if (array_key_exists('notes', $data)) {
            $contract->notes = $data['notes'];
        }

        if ($contract->end_date && $contract->start_date && $contract->end_date->lt($contract->start_date)) {
            return ApiResponse::error('End date must be on or after start date.', 'VALIDATION_ERROR', 422);
        }

        $contract->save();

        return ApiResponse::success($this->transform($this->find($uuid, $tenantId)));
    }

    public function destroy(string $uuid, TenantContext $ctx): JsonResponse
    {
        $contract = $this->find($uuid, (int) $ctx->id());
        if (! $contract) {
            return ApiResponse::error('Fleet contract not found.', 'NOT_FOUND', 404);
        }

        if ($contract->status === 'active') {
            return ApiResponse::error(
                'Cannot delete an active contract. Cancel or expire it first.',
                'ACTIVE_CONTRACT',
                422
            );
        }

        $contract->delete();

        return ApiResponse::success(['deleted' => true]);
    }

    protected function syncExpired(int $tenantId): void
    {
        FleetContract::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('status', 'active')
            ->whereNotNull('end_date')
            ->whereDate('end_date', '<', now()->toDateString())
            ->update(['status' => 'expired']);
    }

    protected function defaultBranchId(int $tenantId): int
    {
        $id = Branch::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->orderBy('id')
            ->value('id');

        return (int) ($id ?: 1);
    }

    protected function find(string $uuid, int $tenantId): ?FleetContract
    {
        return FleetContract::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->with([
                'fleetAccount' => fn ($q) => $q->withoutGlobalScopes()->with([
                    'customer' => fn ($cq) => $cq->withoutGlobalScopes(),
                ]),
            ])
            ->first();
    }

    protected function transform(FleetContract $c): array
    {
        $account = $c->fleetAccount;
        $customer = $account?->customer;
        $daysRemaining = null;
        if ($c->end_date && in_array($c->status, ['active', 'draft'], true)) {
            $daysRemaining = (int) now()->startOfDay()->diffInDays($c->end_date->copy()->startOfDay(), false);
        }

        return [
            'uuid' => $c->uuid,
            'contract_number' => $c->contract_number,
            'title' => $c->title,
            'status' => $c->status,
            'start_date' => $c->start_date?->toDateString(),
            'end_date' => $c->end_date?->toDateString(),
            'signed_on' => $c->signed_on?->toDateString(),
            'contract_value' => $c->contract_value,
            'billing_cycle' => $c->billing_cycle,
            'payment_terms_days' => $c->payment_terms_days,
            'vehicle_limit' => $c->vehicle_limit,
            'auto_renew' => (bool) $c->auto_renew,
            'coverage_summary' => $c->coverage_summary,
            'notes' => $c->notes,
            'days_remaining' => $daysRemaining,
            'fleet_account' => $account ? [
                'uuid' => $account->uuid,
                'account_code' => $account->account_code,
                'status' => $account->status,
                'customer' => $customer ? [
                    'uuid' => $customer->uuid,
                    'display_name' => $customer->display_name,
                ] : null,
            ] : null,
        ];
    }
}
