<?php

namespace App\Http\Controllers\Api\V1\Staff\Crm;

use App\Domain\Crm\Models\Customer;
use App\Domain\Crm\Models\CustomerGroup;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class CustomerGroupController extends Controller
{
    public function index(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = $tenantContext->id();
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';

        $query = CustomerGroup::query()
            ->withoutGlobalScopes()
            ->withCount('customers')
            ->where('tenant_id', $tenantId)
            ->orderBy('name');

        if ($status === 'active') {
            $query->where('is_active', true);
        } elseif ($status === 'inactive') {
            $query->where('is_active', false);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($term) {
                $q->where('code', 'like', $term)
                    ->orWhere('name', 'like', $term)
                    ->orWhere('description', 'like', $term);
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $base = CustomerGroup::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        $summary = [
            'total' => (clone $base)->count(),
            'active' => (clone $base)->where('is_active', true)->count(),
            'inactive' => (clone $base)->where('is_active', false)->count(),
            'members' => (int) DB::table('customer_group_customer as pivot')
                ->join('customers', 'customers.id', '=', 'pivot.customer_id')
                ->where('pivot.tenant_id', $tenantId)
                ->whereNull('customers.deleted_at')
                ->count(),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (CustomerGroup $g) => $this->transform($g))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'status' => $status !== '' ? $status : null,
                    'q' => $search !== '' ? $search : null,
                ],
            ]
        );
    }

    public function store(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = $tenantContext->id();
        $data = $request->validate([
            'code' => [
                'required', 'string', 'max:40',
                Rule::unique('customer_groups', 'code')->where(fn ($q) => $q->where('tenant_id', $tenantId)->whereNull('deleted_at')),
            ],
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $group = CustomerGroup::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'code' => strtoupper(trim($data['code'])),
            'name' => trim($data['name']),
            'description' => isset($data['description']) ? trim((string) $data['description']) ?: null : null,
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : true,
        ]);

        $group->loadCount('customers');

        return ApiResponse::success($this->transform($group), status: 201);
    }

    public function show(string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $group = $this->find($uuid, (int) $tenantContext->id());
        if (! $group) {
            return ApiResponse::error('Customer group not found.', 'NOT_FOUND', 404);
        }

        $group->loadCount('customers');
        $members = $group->customers()
            ->orderBy('display_name')
            ->get()
            ->map(fn (Customer $c) => $this->transformMember($c))
            ->values();

        return ApiResponse::success([
            ...$this->transform($group),
            'members' => $members,
        ]);
    }

    public function update(Request $request, string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = (int) $tenantContext->id();
        $group = $this->find($uuid, $tenantId);
        if (! $group) {
            return ApiResponse::error('Customer group not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'code' => [
                'sometimes', 'string', 'max:40',
                Rule::unique('customer_groups', 'code')
                    ->where(fn ($q) => $q->where('tenant_id', $tenantId)->whereNull('deleted_at'))
                    ->ignore($group->id),
            ],
            'name' => ['sometimes', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if (isset($data['code'])) {
            $data['code'] = strtoupper(trim($data['code']));
        }
        if (isset($data['name'])) {
            $data['name'] = trim($data['name']);
        }
        if (array_key_exists('description', $data)) {
            $data['description'] = $data['description'] !== null ? (trim((string) $data['description']) ?: null) : null;
        }

        $group->fill($data)->save();
        $group->loadCount('customers');

        return ApiResponse::success($this->transform($group));
    }

    public function destroy(string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $group = $this->find($uuid, (int) $tenantContext->id());
        if (! $group) {
            return ApiResponse::error('Customer group not found.', 'NOT_FOUND', 404);
        }

        $group->customers()->detach();
        $group->delete();

        return ApiResponse::success(['uuid' => $uuid, 'deleted' => true]);
    }

    public function syncMembers(Request $request, string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = (int) $tenantContext->id();
        $group = $this->find($uuid, $tenantId);
        if (! $group) {
            return ApiResponse::error('Customer group not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'customer_uuids' => ['required', 'array'],
            'customer_uuids.*' => ['uuid'],
        ]);

        $customers = Customer::query()
            ->withoutGlobalScope(\App\Domain\Tenancy\Scopes\TenantScope::class)
            ->where('tenant_id', $tenantId)
            ->whereIn('uuid', $data['customer_uuids'])
            ->get();

        $sync = [];
        foreach ($customers as $customer) {
            $sync[$customer->id] = ['tenant_id' => $tenantId];
        }

        $group->customers()->sync($sync);
        $group->loadCount('customers');

        $members = $group->customers()
            ->orderBy('display_name')
            ->get()
            ->map(fn (Customer $c) => $this->transformMember($c))
            ->values();

        return ApiResponse::success([
            ...$this->transform($group),
            'members' => $members,
        ]);
    }

    public function addMember(Request $request, string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = (int) $tenantContext->id();
        $group = $this->find($uuid, $tenantId);
        if (! $group) {
            return ApiResponse::error('Customer group not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'customer_uuid' => ['required', 'uuid'],
        ]);

        $customer = Customer::query()
            ->withoutGlobalScope(\App\Domain\Tenancy\Scopes\TenantScope::class)
            ->where('tenant_id', $tenantId)
            ->where('uuid', $data['customer_uuid'])
            ->first();

        if (! $customer) {
            return ApiResponse::error('Customer not found.', 'NOT_FOUND', 404);
        }

        $group->customers()->syncWithoutDetaching([
            $customer->id => ['tenant_id' => $tenantId],
        ]);
        $group->loadCount('customers');

        return ApiResponse::success($this->transformMember($customer), status: 201);
    }

    public function removeMember(string $uuid, string $customerUuid, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = (int) $tenantContext->id();
        $group = $this->find($uuid, $tenantId);
        if (! $group) {
            return ApiResponse::error('Customer group not found.', 'NOT_FOUND', 404);
        }

        $customer = Customer::query()
            ->withoutGlobalScope(\App\Domain\Tenancy\Scopes\TenantScope::class)
            ->where('tenant_id', $tenantId)
            ->where('uuid', $customerUuid)
            ->first();

        if (! $customer) {
            return ApiResponse::error('Customer not found.', 'NOT_FOUND', 404);
        }

        $group->customers()->detach($customer->id);

        return ApiResponse::success(['customer_uuid' => $customerUuid, 'removed' => true]);
    }

    protected function find(string $uuid, int $tenantId): ?CustomerGroup
    {
        return CustomerGroup::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->first();
    }

    protected function transform(CustomerGroup $group): array
    {
        return [
            'uuid' => $group->uuid,
            'code' => $group->code,
            'name' => $group->name,
            'description' => $group->description,
            'is_active' => (bool) $group->is_active,
            'status' => $group->is_active ? 'active' : 'inactive',
            'members_count' => (int) ($group->customers_count ?? 0),
        ];
    }

    protected function transformMember(Customer $c): array
    {
        return [
            'uuid' => $c->uuid,
            'display_name' => $c->display_name,
            'customer_type' => $c->customer_type,
            'phone' => $c->phone,
            'email' => $c->email,
        ];
    }
}
