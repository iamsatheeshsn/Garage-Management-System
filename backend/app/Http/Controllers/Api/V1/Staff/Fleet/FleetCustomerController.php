<?php

namespace App\Http\Controllers\Api\V1\Staff\Fleet;

use App\Domain\Crm\Models\Customer;
use App\Domain\Fleet\Models\FleetAccount;
use App\Domain\Organization\Services\NumberSeriesService;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class FleetCustomerController extends Controller
{
    private const STATUSES = ['active', 'inactive', 'suspended'];

    private const BILLING_CYCLES = ['monthly', 'weekly', 'per_job'];

    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $billingCycle = is_string($request->query('billing_cycle')) ? trim($request->query('billing_cycle')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';

        $query = FleetAccount::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with([
                'customer' => fn ($q) => $q->withoutGlobalScopes()->withCount('vehicles'),
            ])
            ->orderBy('account_code');

        if ($status !== '' && in_array($status, self::STATUSES, true)) {
            $query->where('status', $status);
        }

        if ($billingCycle !== '' && in_array($billingCycle, self::BILLING_CYCLES, true)) {
            $query->where('billing_cycle', $billingCycle);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($term, $tenantId) {
                $q->where('account_code', 'like', $term)
                    ->orWhere('primary_contact_name', 'like', $term)
                    ->orWhere('primary_contact_phone', 'like', $term)
                    ->orWhere('primary_contact_email', 'like', $term)
                    ->orWhere('billing_email', 'like', $term)
                    ->orWhere('notes', 'like', $term)
                    ->orWhereHas('customer', function ($cq) use ($term, $tenantId) {
                        $cq->withoutGlobalScopes()
                            ->where('tenant_id', $tenantId)
                            ->where(function ($inner) use ($term) {
                                $inner->where('display_name', 'like', $term)
                                    ->orWhere('phone', 'like', $term)
                                    ->orWhere('email', 'like', $term)
                                    ->orWhere('tax_id', 'like', $term);
                            });
                    });
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $base = FleetAccount::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        $summary = [
            'total' => (clone $base)->count(),
            'active' => (clone $base)->where('status', 'active')->count(),
            'inactive' => (clone $base)->where('status', 'inactive')->count(),
            'suspended' => (clone $base)->where('status', 'suspended')->count(),
            'open_value' => (float) (clone $base)->whereNotNull('credit_limit')->sum('credit_limit'),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (FleetAccount $a) => $this->transform($a))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'status' => $status !== '' ? $status : null,
                    'billing_cycle' => $billingCycle !== '' ? $billingCycle : null,
                    'q' => $search !== '' ? $search : null,
                ],
            ]
        );
    }

    public function show(string $uuid, TenantContext $ctx): JsonResponse
    {
        $account = $this->find($uuid, (int) $ctx->id());
        if (! $account) {
            return ApiResponse::error('Fleet customer not found.', 'NOT_FOUND', 404);
        }

        return ApiResponse::success($this->transform($account));
    }

    public function store(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $data = $request->validate([
            'account_code' => [
                'nullable', 'string', 'max:40',
                Rule::unique('fleet_accounts', 'account_code')->where(fn ($q) => $q->where('tenant_id', $tenantId)->whereNull('deleted_at')),
            ],
            'company_name' => ['required_without:customer_uuid', 'nullable', 'string', 'max:200'],
            'tax_id' => ['nullable', 'string', 'max:100'],
            'company_phone' => ['nullable', 'string', 'max:30'],
            'company_email' => ['nullable', 'email', 'max:191'],
            'primary_contact_name' => ['nullable', 'string', 'max:150'],
            'primary_contact_phone' => ['nullable', 'string', 'max:30'],
            'primary_contact_email' => ['nullable', 'email', 'max:191'],
            'billing_email' => ['nullable', 'email', 'max:191'],
            'status' => ['sometimes', Rule::in(self::STATUSES)],
            'billing_cycle' => ['sometimes', Rule::in(self::BILLING_CYCLES)],
            'payment_terms_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'credit_limit' => ['nullable', 'numeric', 'min:0'],
            'account_opened_on' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'customer_uuid' => ['nullable', 'uuid'],
        ]);

        if (empty($data['customer_uuid']) && empty($data['company_name'])) {
            return ApiResponse::error('Company name is required.', 'VALIDATION_ERROR', 422);
        }
        if (! empty($data['customer_uuid'])) {
            $customer = Customer::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('uuid', $data['customer_uuid'])
                ->first();
            if (! $customer) {
                return ApiResponse::error('Customer not found.', 'NOT_FOUND', 404);
            }
            $exists = FleetAccount::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('customer_id', $customer->id)
                ->exists();
            if ($exists) {
                return ApiResponse::error('This customer already has a fleet account.', 'DUPLICATE_FLEET', 422);
            }
        }

        $account = DB::transaction(function () use ($data, $tenantId) {
            if (! empty($data['customer_uuid'])) {
                $customer = Customer::query()->withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->where('uuid', $data['customer_uuid'])
                    ->firstOrFail();
                if ($customer->customer_type !== 'corporate') {
                    $customer->customer_type = 'corporate';
                    $customer->save();
                }
            } else {
                $customer = Customer::query()->withoutGlobalScopes()->create([
                    'uuid' => (string) Str::uuid(),
                    'tenant_id' => $tenantId,
                    'customer_type' => 'corporate',
                    'display_name' => $data['company_name'],
                    'tax_id' => $data['tax_id'] ?? null,
                    'phone' => $data['company_phone'] ?? null,
                    'email' => $data['company_email'] ?? null,
                    'notes' => $data['notes'] ?? null,
                ]);
            }

            $code = ! empty($data['account_code'])
                ? strtoupper(trim($data['account_code']))
                : app(NumberSeriesService::class)->allocate($tenantId, $this->defaultBranchId($tenantId), 'fleet_account');

            return FleetAccount::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenantId,
                'customer_id' => $customer->id,
                'account_code' => $code,
                'primary_contact_name' => $data['primary_contact_name'] ?? null,
                'primary_contact_phone' => $data['primary_contact_phone'] ?? null,
                'primary_contact_email' => $data['primary_contact_email'] ?? null,
                'billing_email' => $data['billing_email'] ?? ($data['company_email'] ?? null),
                'status' => $data['status'] ?? 'active',
                'billing_cycle' => $data['billing_cycle'] ?? 'monthly',
                'payment_terms_days' => $data['payment_terms_days'] ?? 30,
                'credit_limit' => isset($data['credit_limit']) ? round((float) $data['credit_limit'], 2) : null,
                'account_opened_on' => $data['account_opened_on'] ?? now()->toDateString(),
                'notes' => $data['notes'] ?? null,
            ]);
        });

        return ApiResponse::success($this->transform($this->find($account->uuid, $tenantId)), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $account = $this->find($uuid, $tenantId);
        if (! $account) {
            return ApiResponse::error('Fleet customer not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'company_name' => ['sometimes', 'string', 'max:200'],
            'tax_id' => ['nullable', 'string', 'max:100'],
            'company_phone' => ['nullable', 'string', 'max:30'],
            'company_email' => ['nullable', 'email', 'max:191'],
            'primary_contact_name' => ['nullable', 'string', 'max:150'],
            'primary_contact_phone' => ['nullable', 'string', 'max:30'],
            'primary_contact_email' => ['nullable', 'email', 'max:191'],
            'billing_email' => ['nullable', 'email', 'max:191'],
            'status' => ['sometimes', Rule::in(self::STATUSES)],
            'billing_cycle' => ['sometimes', Rule::in(self::BILLING_CYCLES)],
            'payment_terms_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'credit_limit' => ['nullable', 'numeric', 'min:0'],
            'account_opened_on' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:5000'],
        ]);

        DB::transaction(function () use ($account, $data) {
            $customer = $account->customer;
            if ($customer) {
                if (isset($data['company_name'])) {
                    $customer->display_name = $data['company_name'];
                }
                if (array_key_exists('tax_id', $data)) {
                    $customer->tax_id = $data['tax_id'];
                }
                if (array_key_exists('company_phone', $data)) {
                    $customer->phone = $data['company_phone'];
                }
                if (array_key_exists('company_email', $data)) {
                    $customer->email = $data['company_email'];
                }
                if (array_key_exists('notes', $data) && ! empty($data['notes'])) {
                    $customer->notes = $data['notes'];
                }
                $customer->customer_type = 'corporate';
                $customer->save();
            }

            foreach ([
                'primary_contact_name', 'primary_contact_phone', 'primary_contact_email',
                'billing_email', 'status', 'billing_cycle', 'account_opened_on', 'notes',
            ] as $field) {
                if (array_key_exists($field, $data)) {
                    $account->{$field} = $data[$field];
                }
            }
            if (array_key_exists('payment_terms_days', $data)) {
                $account->payment_terms_days = $data['payment_terms_days'] ?? 30;
            }
            if (array_key_exists('credit_limit', $data)) {
                $account->credit_limit = $data['credit_limit'] !== null
                    ? round((float) $data['credit_limit'], 2)
                    : null;
            }
            $account->save();
        });

        return ApiResponse::success($this->transform($this->find($uuid, $tenantId)));
    }

    public function destroy(string $uuid, TenantContext $ctx): JsonResponse
    {
        $account = $this->find($uuid, (int) $ctx->id());
        if (! $account) {
            return ApiResponse::error('Fleet customer not found.', 'NOT_FOUND', 404);
        }

        $vehicleCount = (int) ($account->customer?->vehicles_count ?? $account->customer?->vehicles()->count() ?? 0);
        if ($vehicleCount > 0) {
            return ApiResponse::error(
                'Cannot delete a fleet account that still has vehicles. Suspend it instead.',
                'HAS_VEHICLES',
                422
            );
        }

        $account->delete();

        return ApiResponse::success(['deleted' => true]);
    }

    protected function defaultBranchId(int $tenantId): int
    {
        $id = \App\Domain\Organization\Models\Branch::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->orderBy('id')
            ->value('id');

        return (int) ($id ?: 1);
    }

    protected function find(string $uuid, int $tenantId): ?FleetAccount
    {
        return FleetAccount::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->with([
                'customer' => fn ($q) => $q->withoutGlobalScopes()->withCount('vehicles'),
            ])
            ->first();
    }

    protected function transform(FleetAccount $a): array
    {
        $customer = $a->customer;

        return [
            'uuid' => $a->uuid,
            'account_code' => $a->account_code,
            'status' => $a->status,
            'billing_cycle' => $a->billing_cycle,
            'payment_terms_days' => $a->payment_terms_days,
            'credit_limit' => $a->credit_limit,
            'account_opened_on' => $a->account_opened_on?->toDateString(),
            'primary_contact_name' => $a->primary_contact_name,
            'primary_contact_phone' => $a->primary_contact_phone,
            'primary_contact_email' => $a->primary_contact_email,
            'billing_email' => $a->billing_email,
            'notes' => $a->notes,
            'vehicles_count' => (int) ($customer?->vehicles_count ?? 0),
            'customer' => $customer ? [
                'uuid' => $customer->uuid,
                'display_name' => $customer->display_name,
                'phone' => $customer->phone,
                'email' => $customer->email,
                'tax_id' => $customer->tax_id,
                'customer_type' => $customer->customer_type,
            ] : null,
        ];
    }
}
