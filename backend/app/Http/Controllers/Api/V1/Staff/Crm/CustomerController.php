<?php

namespace App\Http\Controllers\Api\V1\Staff\Crm;

use App\Domain\Crm\Models\Customer;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class CustomerController extends Controller
{
    public function index(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = $tenantContext->id();
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $type = is_string($request->query('customer_type')) ? trim($request->query('customer_type')) : '';

        $query = Customer::query()
            ->withoutGlobalScopes()
            ->withCount('vehicles')
            ->where('tenant_id', $tenantId)
            ->orderBy('display_name');

        if ($type === 'individual' || $type === 'corporate') {
            $query->where('customer_type', $type);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($term) {
                $q->where('display_name', 'like', $term)
                    ->orWhere('phone', 'like', $term)
                    ->orWhere('alt_phone', 'like', $term)
                    ->orWhere('email', 'like', $term)
                    ->orWhere('tax_id', 'like', $term);
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $base = Customer::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        $summary = [
            'total' => (clone $base)->count(),
            'individual' => (clone $base)->where('customer_type', 'individual')->count(),
            'corporate' => (clone $base)->where('customer_type', 'corporate')->count(),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (Customer $c) => $this->transform($c))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'customer_type' => $type !== '' ? $type : null,
                    'q' => $search !== '' ? $search : null,
                ],
            ]
        );
    }

    public function store(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $data = $request->validate([
            'customer_type' => ['nullable', 'in:individual,corporate'],
            'display_name' => ['required', 'string', 'max:200'],
            'email' => ['nullable', 'email', 'max:191'],
            'phone' => ['nullable', 'string', 'max:30'],
            'alt_phone' => ['nullable', 'string', 'max:30'],
            'tax_id' => ['nullable', 'string', 'max:100'],
            'billing_address_json' => ['nullable', 'array'],
            'notes' => ['nullable', 'string'],
        ]);

        $customer = Customer::query()->withoutGlobalScopes()->create([
            ...$data,
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantContext->id(),
            'customer_type' => $data['customer_type'] ?? 'individual',
        ]);

        $customer->loadCount('vehicles');

        return ApiResponse::success($this->transform($customer), status: 201);
    }

    public function show(string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $customer = $this->find($uuid, (int) $tenantContext->id());
        if (! $customer) {
            return ApiResponse::error('Customer not found.', 'NOT_FOUND', 404);
        }

        return ApiResponse::success($this->transform($customer->load('vehicles')->loadCount('vehicles')));
    }

    public function update(Request $request, string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $customer = $this->find($uuid, (int) $tenantContext->id());
        if (! $customer) {
            return ApiResponse::error('Customer not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'customer_type' => ['sometimes', 'in:individual,corporate'],
            'display_name' => ['sometimes', 'string', 'max:200'],
            'email' => ['nullable', 'email', 'max:191'],
            'phone' => ['nullable', 'string', 'max:30'],
            'alt_phone' => ['nullable', 'string', 'max:30'],
            'tax_id' => ['nullable', 'string', 'max:100'],
            'billing_address_json' => ['nullable', 'array'],
            'notes' => ['nullable', 'string'],
        ]);

        $customer->fill($data)->save();
        $customer = $customer->fresh();
        $customer?->loadCount('vehicles');

        return ApiResponse::success($this->transform($customer));
    }

    public function destroy(string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $customer = $this->find($uuid, (int) $tenantContext->id());
        if (! $customer) {
            return ApiResponse::error('Customer not found.', 'NOT_FOUND', 404);
        }
        $customer->delete();

        return ApiResponse::success(['message' => 'Deleted.']);
    }

    protected function find(string $uuid, int $tenantId): ?Customer
    {
        return Customer::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->first();
    }

    protected function transform(?Customer $c): array
    {
        if (! $c) {
            return [];
        }

        return [
            'uuid' => $c->uuid,
            'customer_type' => $c->customer_type,
            'display_name' => $c->display_name,
            'email' => $c->email,
            'phone' => $c->phone,
            'alt_phone' => $c->alt_phone,
            'tax_id' => $c->tax_id,
            'billing_address_json' => $c->billing_address_json,
            'notes' => $c->notes,
            'vehicles_count' => (int) ($c->vehicles_count ?? 0),
            'vehicles' => $c->relationLoaded('vehicles')
                ? $c->vehicles->map(fn ($v) => [
                    'uuid' => $v->uuid,
                    'plate_no' => $v->plate_no,
                    'make' => $v->make,
                    'model' => $v->model,
                ])->values()
                : null,
        ];
    }
}
