<?php

namespace App\Http\Controllers\Api\V1\Staff\Crm;

use App\Domain\Crm\Models\Customer;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Domain\Vehicle\Models\Vehicle;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class VehicleController extends Controller
{
    public function index(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = (int) $tenantContext->id();
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $customerUuid = is_string($request->query('customer_uuid')) ? trim($request->query('customer_uuid')) : '';
        $fuelType = is_string($request->query('fuel_type')) ? trim($request->query('fuel_type')) : '';

        $query = Vehicle::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with(['customer' => fn ($q) => $q->withoutGlobalScopes()])
            ->orderByDesc('id');

        $customerId = null;
        if ($customerUuid !== '') {
            $customer = Customer::query()
                ->withoutGlobalScope(\App\Domain\Tenancy\Scopes\TenantScope::class)
                ->where('tenant_id', $tenantId)
                ->where('uuid', $customerUuid)
                ->first();
            if (! $customer) {
                return ApiResponse::success([], [
                    'current_page' => 1,
                    'last_page' => 1,
                    'total' => 0,
                    'per_page' => min((int) $request->query('per_page', 10), 100),
                    'summary' => [
                        'total' => 0,
                        'with_vin' => 0,
                        'makes' => 0,
                        'owners' => 0,
                    ],
                    'filters' => [
                        'q' => $search !== '' ? $search : null,
                        'customer_uuid' => $customerUuid,
                        'fuel_type' => $fuelType !== '' ? $fuelType : null,
                    ],
                ]);
            }
            $customerId = $customer->id;
            $query->where('customer_id', $customer->id);
        }

        if ($fuelType !== '') {
            $query->where('fuel_type', $fuelType);
        }

        if ($search !== '') {
            $norm = Vehicle::normalizePlate($search);
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($search, $norm, $term) {
                $q->where('plate_no_normalized', 'like', '%'.$norm.'%')
                    ->orWhere('vin', 'like', $term)
                    ->orWhere('make', 'like', $term)
                    ->orWhere('model', 'like', $term)
                    ->orWhere('color', 'like', $term)
                    ->orWhereHas('customer', function ($cq) use ($term) {
                        $cq->withoutGlobalScopes()->where('display_name', 'like', $term);
                    });
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $base = Vehicle::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        if ($customerId !== null) {
            $base->where('customer_id', $customerId);
        }

        $summary = [
            'total' => (clone $base)->count(),
            'with_vin' => (clone $base)->whereNotNull('vin')->where('vin', '!=', '')->count(),
            'makes' => (clone $base)->whereNotNull('make')->where('make', '!=', '')->distinct('make')->count('make'),
            'owners' => (clone $base)->distinct('customer_id')->count('customer_id'),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (Vehicle $v) => $this->transform($v))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'q' => $search !== '' ? $search : null,
                    'customer_uuid' => $customerUuid !== '' ? $customerUuid : null,
                    'fuel_type' => $fuelType !== '' ? $fuelType : null,
                ],
            ]
        );
    }

    public function store(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = (int) $tenantContext->id();
        $data = $request->validate([
            'customer_uuid' => ['required', 'uuid'],
            'plate_no' => ['required', 'string', 'max:30'],
            'vin' => ['nullable', 'string', 'max:32'],
            'make' => ['nullable', 'string', 'max:80'],
            'model' => ['nullable', 'string', 'max:80'],
            'year' => ['nullable', 'integer', 'min:1900', 'max:2100'],
            'color' => ['nullable', 'string', 'max:50'],
            'fuel_type' => ['nullable', 'string', 'max:20'],
            'odometer_unit' => ['nullable', 'in:km,mi'],
            'last_odometer' => ['nullable', 'numeric'],
            'notes' => ['nullable', 'string'],
        ]);

        $customer = Customer::query()
            ->withoutGlobalScope(\App\Domain\Tenancy\Scopes\TenantScope::class)
            ->where('tenant_id', $tenantId)
            ->where('uuid', $data['customer_uuid'])
            ->first();

        if (! $customer) {
            return ApiResponse::error('Customer not found.', 'CUSTOMER_NOT_FOUND', 404);
        }

        $normalized = Vehicle::normalizePlate($data['plate_no']);
        $exists = Vehicle::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('plate_no_normalized', $normalized)
            ->exists();

        if ($exists) {
            return ApiResponse::error(
                'Plate number already registered.',
                'PLATE_EXISTS',
                422,
                ['plate_no' => ['This plate is already registered for this garage.']],
            );
        }

        $vehicle = Vehicle::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'customer_id' => $customer->id,
            'plate_no' => strtoupper(trim($data['plate_no'])),
            'plate_no_normalized' => $normalized,
            'vin' => isset($data['vin']) ? (trim((string) $data['vin']) ?: null) : null,
            'make' => isset($data['make']) ? (trim((string) $data['make']) ?: null) : null,
            'model' => isset($data['model']) ? (trim((string) $data['model']) ?: null) : null,
            'year' => $data['year'] ?? null,
            'color' => isset($data['color']) ? (trim((string) $data['color']) ?: null) : null,
            'fuel_type' => isset($data['fuel_type']) ? (trim((string) $data['fuel_type']) ?: null) : null,
            'odometer_unit' => $data['odometer_unit'] ?? 'km',
            'last_odometer' => $data['last_odometer'] ?? null,
            'notes' => isset($data['notes']) ? (trim((string) $data['notes']) ?: null) : null,
        ]);

        return ApiResponse::success($this->transform($vehicle->load(['customer' => fn ($q) => $q->withoutGlobalScopes()])), status: 201);
    }

    public function show(string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $vehicle = Vehicle::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantContext->id())
            ->where('uuid', $uuid)
            ->with(['customer' => fn ($q) => $q->withoutGlobalScopes()])
            ->first();

        if (! $vehicle) {
            return ApiResponse::error('Vehicle not found.', 'NOT_FOUND', 404);
        }

        return ApiResponse::success($this->transform($vehicle));
    }

    public function update(Request $request, string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = (int) $tenantContext->id();
        $vehicle = Vehicle::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->first();

        if (! $vehicle) {
            return ApiResponse::error('Vehicle not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'customer_uuid' => ['sometimes', 'uuid'],
            'plate_no' => ['sometimes', 'string', 'max:30'],
            'vin' => ['nullable', 'string', 'max:32'],
            'make' => ['nullable', 'string', 'max:80'],
            'model' => ['nullable', 'string', 'max:80'],
            'year' => ['nullable', 'integer', 'min:1900', 'max:2100'],
            'color' => ['nullable', 'string', 'max:50'],
            'fuel_type' => ['nullable', 'string', 'max:20'],
            'odometer_unit' => ['nullable', 'in:km,mi'],
            'last_odometer' => ['nullable', 'numeric'],
            'notes' => ['nullable', 'string'],
        ]);

        if (isset($data['customer_uuid'])) {
            $customer = Customer::query()
                ->withoutGlobalScope(\App\Domain\Tenancy\Scopes\TenantScope::class)
                ->where('tenant_id', $tenantId)
                ->where('uuid', $data['customer_uuid'])
                ->first();
            if (! $customer) {
                return ApiResponse::error('Customer not found.', 'CUSTOMER_NOT_FOUND', 404);
            }
            $vehicle->customer_id = $customer->id;
            unset($data['customer_uuid']);
        }

        if (isset($data['plate_no'])) {
            $data['plate_no'] = strtoupper(trim($data['plate_no']));
            $normalized = Vehicle::normalizePlate($data['plate_no']);
            $exists = Vehicle::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('plate_no_normalized', $normalized)
                ->where('id', '!=', $vehicle->id)
                ->exists();
            if ($exists) {
                return ApiResponse::error(
                    'Plate number already registered.',
                    'PLATE_EXISTS',
                    422,
                    ['plate_no' => ['This plate is already registered for this garage.']],
                );
            }
            $data['plate_no_normalized'] = $normalized;
        }

        foreach (['vin', 'make', 'model', 'color', 'fuel_type', 'notes'] as $nullable) {
            if (array_key_exists($nullable, $data) && is_string($data[$nullable])) {
                $data[$nullable] = trim($data[$nullable]) ?: null;
            }
        }

        $vehicle->fill($data)->save();

        return ApiResponse::success($this->transform($vehicle->fresh()->load(['customer' => fn ($q) => $q->withoutGlobalScopes()])));
    }

    public function destroy(string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $vehicle = Vehicle::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantContext->id())
            ->where('uuid', $uuid)
            ->first();

        if (! $vehicle) {
            return ApiResponse::error('Vehicle not found.', 'NOT_FOUND', 404);
        }

        $vehicle->delete();

        return ApiResponse::success(['message' => 'Deleted.']);
    }

    protected function transform(Vehicle $v): array
    {
        return [
            'uuid' => $v->uuid,
            'plate_no' => $v->plate_no,
            'vin' => $v->vin,
            'make' => $v->make,
            'model' => $v->model,
            'year' => $v->year,
            'color' => $v->color,
            'fuel_type' => $v->fuel_type,
            'odometer_unit' => $v->odometer_unit,
            'last_odometer' => $v->last_odometer !== null ? (float) $v->last_odometer : null,
            'notes' => $v->notes,
            'customer' => $v->relationLoaded('customer') && $v->customer ? [
                'uuid' => $v->customer->uuid,
                'display_name' => $v->customer->display_name,
            ] : null,
        ];
    }
}
