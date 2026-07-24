<?php

namespace App\Http\Controllers\Api\V1\Staff\Fleet;

use App\Domain\Fleet\Models\FleetAccount;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Domain\Vehicle\Models\Vehicle;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class FleetVehicleController extends Controller
{
    private const FLEET_STATUSES = ['active', 'inactive', 'in_workshop', 'retired'];

    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $status = is_string($request->query('fleet_status')) ? trim($request->query('fleet_status')) : '';
        $fuelType = is_string($request->query('fuel_type')) ? trim($request->query('fuel_type')) : '';
        $accountUuid = is_string($request->query('fleet_account_uuid')) ? trim($request->query('fleet_account_uuid')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';

        $fleetCustomerIds = $this->fleetCustomerIds($tenantId);
        $query = Vehicle::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->whereIn('customer_id', $fleetCustomerIds->isEmpty() ? [0] : $fleetCustomerIds->all())
            ->with([
                'customer' => fn ($q) => $q->withoutGlobalScopes(),
            ])
            ->orderBy('plate_no');

        $accountCustomerId = null;
        if ($accountUuid !== '') {
            $account = FleetAccount::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('uuid', $accountUuid)
                ->first();
            if (! $account) {
                return $this->emptyPage($request, $status, $fuelType, $accountUuid, $search);
            }
            $accountCustomerId = (int) $account->customer_id;
            $query->where('customer_id', $accountCustomerId);
        }

        if ($status !== '' && in_array($status, self::FLEET_STATUSES, true)) {
            if ($status === 'active') {
                $query->where(function ($q) {
                    $q->where('fleet_status', 'active')->orWhereNull('fleet_status');
                });
            } else {
                $query->where('fleet_status', $status);
            }
        }

        if ($fuelType !== '') {
            $query->where('fuel_type', $fuelType);
        }

        if ($search !== '') {
            $norm = Vehicle::normalizePlate($search);
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($norm, $term) {
                $q->where('plate_no_normalized', 'like', '%'.$norm.'%')
                    ->orWhere('vin', 'like', $term)
                    ->orWhere('make', 'like', $term)
                    ->orWhere('model', 'like', $term)
                    ->orWhere('fleet_unit_code', 'like', $term)
                    ->orWhere('assigned_driver', 'like', $term)
                    ->orWhere('color', 'like', $term)
                    ->orWhereHas('customer', function ($cq) use ($term) {
                        $cq->withoutGlobalScopes()->where('display_name', 'like', $term);
                    });
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));
        $accountsByCustomer = $this->accountsByCustomerId($tenantId);

        $base = Vehicle::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->whereIn('customer_id', $fleetCustomerIds->isEmpty() ? [0] : $fleetCustomerIds->all());
        if ($accountCustomerId !== null) {
            $base->where('customer_id', $accountCustomerId);
        }

        $summary = [
            'total' => (clone $base)->count(),
            'active' => (clone $base)->where(function ($q) {
                $q->where('fleet_status', 'active')->orWhereNull('fleet_status');
            })->count(),
            'inactive' => (clone $base)->where('fleet_status', 'inactive')->count(),
            'in_workshop' => (clone $base)->where('fleet_status', 'in_workshop')->count(),
            'retired' => (clone $base)->where('fleet_status', 'retired')->count(),
            'with_vin' => (clone $base)->whereNotNull('vin')->where('vin', '!=', '')->count(),
            'makes' => (clone $base)->whereNotNull('make')->where('make', '!=', '')->distinct('make')->count('make'),
            'accounts' => $accountCustomerId !== null
                ? 1
                : FleetAccount::query()->withoutGlobalScopes()->where('tenant_id', $tenantId)->count(),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (Vehicle $v) => $this->transform($v, $accountsByCustomer))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'fleet_status' => $status !== '' ? $status : null,
                    'fuel_type' => $fuelType !== '' ? $fuelType : null,
                    'fleet_account_uuid' => $accountUuid !== '' ? $accountUuid : null,
                    'q' => $search !== '' ? $search : null,
                ],
            ]
        );
    }

    public function show(string $uuid, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $vehicle = $this->findFleetVehicle($uuid, $tenantId);
        if (! $vehicle) {
            return ApiResponse::error('Fleet vehicle not found.', 'NOT_FOUND', 404);
        }

        return ApiResponse::success($this->transform($vehicle, $this->accountsByCustomerId($tenantId)));
    }

    public function store(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $data = $request->validate([
            'fleet_account_uuid' => ['required', 'uuid'],
            'plate_no' => ['required', 'string', 'max:30'],
            'vin' => ['nullable', 'string', 'max:32'],
            'make' => ['nullable', 'string', 'max:80'],
            'model' => ['nullable', 'string', 'max:80'],
            'year' => ['nullable', 'integer', 'min:1900', 'max:2100'],
            'color' => ['nullable', 'string', 'max:50'],
            'fuel_type' => ['nullable', 'string', 'max:20'],
            'odometer_unit' => ['nullable', 'in:km,mi'],
            'last_odometer' => ['nullable', 'numeric'],
            'fleet_unit_code' => ['nullable', 'string', 'max:40'],
            'fleet_status' => ['sometimes', Rule::in(self::FLEET_STATUSES)],
            'assigned_driver' => ['nullable', 'string', 'max:150'],
            'notes' => ['nullable', 'string', 'max:5000'],
        ]);

        $account = FleetAccount::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $data['fleet_account_uuid'])
            ->first();
        if (! $account) {
            return ApiResponse::error('Fleet account not found.', 'NOT_FOUND', 404);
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
            'customer_id' => $account->customer_id,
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
            'fleet_unit_code' => isset($data['fleet_unit_code']) ? (strtoupper(trim((string) $data['fleet_unit_code'])) ?: null) : null,
            'fleet_status' => $data['fleet_status'] ?? 'active',
            'assigned_driver' => isset($data['assigned_driver']) ? (trim((string) $data['assigned_driver']) ?: null) : null,
        ]);

        $vehicle->load(['customer' => fn ($q) => $q->withoutGlobalScopes()]);

        return ApiResponse::success($this->transform($vehicle, $this->accountsByCustomerId($tenantId)), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $vehicle = $this->findFleetVehicle($uuid, $tenantId);
        if (! $vehicle) {
            return ApiResponse::error('Fleet vehicle not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'fleet_account_uuid' => ['sometimes', 'uuid'],
            'plate_no' => ['sometimes', 'string', 'max:30'],
            'vin' => ['nullable', 'string', 'max:32'],
            'make' => ['nullable', 'string', 'max:80'],
            'model' => ['nullable', 'string', 'max:80'],
            'year' => ['nullable', 'integer', 'min:1900', 'max:2100'],
            'color' => ['nullable', 'string', 'max:50'],
            'fuel_type' => ['nullable', 'string', 'max:20'],
            'odometer_unit' => ['nullable', 'in:km,mi'],
            'last_odometer' => ['nullable', 'numeric'],
            'fleet_unit_code' => ['nullable', 'string', 'max:40'],
            'fleet_status' => ['sometimes', Rule::in(self::FLEET_STATUSES)],
            'assigned_driver' => ['nullable', 'string', 'max:150'],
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
            $vehicle->customer_id = $account->customer_id;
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
            $vehicle->plate_no = $data['plate_no'];
            $vehicle->plate_no_normalized = $normalized;
        }

        foreach (['vin', 'make', 'model', 'color', 'fuel_type', 'notes', 'assigned_driver'] as $nullable) {
            if (array_key_exists($nullable, $data)) {
                $val = $data[$nullable];
                $vehicle->{$nullable} = is_string($val) ? (trim($val) ?: null) : $val;
            }
        }
        if (array_key_exists('fleet_unit_code', $data)) {
            $vehicle->fleet_unit_code = $data['fleet_unit_code'] !== null && $data['fleet_unit_code'] !== ''
                ? strtoupper(trim((string) $data['fleet_unit_code']))
                : null;
        }
        if (isset($data['year'])) {
            $vehicle->year = $data['year'];
        }
        if (isset($data['odometer_unit'])) {
            $vehicle->odometer_unit = $data['odometer_unit'];
        }
        if (array_key_exists('last_odometer', $data)) {
            $vehicle->last_odometer = $data['last_odometer'];
        }
        if (isset($data['fleet_status'])) {
            $vehicle->fleet_status = $data['fleet_status'];
        }

        if ($vehicle->fleet_status === null) {
            $vehicle->fleet_status = 'active';
        }

        $vehicle->save();
        $vehicle->load(['customer' => fn ($q) => $q->withoutGlobalScopes()]);

        return ApiResponse::success($this->transform($vehicle, $this->accountsByCustomerId($tenantId)));
    }

    public function destroy(string $uuid, TenantContext $ctx): JsonResponse
    {
        $vehicle = $this->findFleetVehicle($uuid, (int) $ctx->id());
        if (! $vehicle) {
            return ApiResponse::error('Fleet vehicle not found.', 'NOT_FOUND', 404);
        }

        if ($vehicle->fleet_status === 'in_workshop') {
            return ApiResponse::error(
                'Cannot delete a vehicle currently in workshop. Mark it inactive or retired after the job closes.',
                'IN_WORKSHOP',
                422
            );
        }

        $vehicle->delete();

        return ApiResponse::success(['deleted' => true]);
    }

    /**
     * @return \Illuminate\Support\Collection<int, int>
     */
    protected function fleetCustomerIds(int $tenantId)
    {
        return FleetAccount::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->pluck('customer_id')
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values();
    }

    /**
     * @return array<int, FleetAccount>
     */
    protected function accountsByCustomerId(int $tenantId): array
    {
        $map = [];
        $accounts = FleetAccount::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with(['customer' => fn ($q) => $q->withoutGlobalScopes()])
            ->get();
        foreach ($accounts as $account) {
            $map[(int) $account->customer_id] = $account;
        }

        return $map;
    }

    protected function findFleetVehicle(string $uuid, int $tenantId): ?Vehicle
    {
        $ids = $this->fleetCustomerIds($tenantId);
        if ($ids->isEmpty()) {
            return null;
        }

        return Vehicle::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->whereIn('customer_id', $ids->all())
            ->with(['customer' => fn ($q) => $q->withoutGlobalScopes()])
            ->first();
    }

    /**
     * @param  array<int, FleetAccount>  $accountsByCustomer
     */
    protected function transform(Vehicle $v, array $accountsByCustomer): array
    {
        $account = $accountsByCustomer[(int) $v->customer_id] ?? null;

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
            'fleet_unit_code' => $v->fleet_unit_code,
            'fleet_status' => $v->fleet_status ?: 'active',
            'assigned_driver' => $v->assigned_driver,
            'customer' => $v->relationLoaded('customer') && $v->customer ? [
                'uuid' => $v->customer->uuid,
                'display_name' => $v->customer->display_name,
            ] : null,
            'fleet_account' => $account ? [
                'uuid' => $account->uuid,
                'account_code' => $account->account_code,
                'status' => $account->status,
                'customer' => $account->customer ? [
                    'uuid' => $account->customer->uuid,
                    'display_name' => $account->customer->display_name,
                ] : null,
            ] : null,
        ];
    }

    protected function emptyPage(Request $request, string $status, string $fuelType, string $accountUuid, string $search): JsonResponse
    {
        return ApiResponse::success([], [
            'current_page' => 1,
            'last_page' => 1,
            'total' => 0,
            'per_page' => min((int) $request->query('per_page', 10), 100),
            'summary' => [
                'total' => 0,
                'active' => 0,
                'inactive' => 0,
                'in_workshop' => 0,
                'retired' => 0,
                'with_vin' => 0,
                'makes' => 0,
                'accounts' => 0,
            ],
            'filters' => [
                'fleet_status' => $status !== '' ? $status : null,
                'fuel_type' => $fuelType !== '' ? $fuelType : null,
                'fleet_account_uuid' => $accountUuid !== '' ? $accountUuid : null,
                'q' => $search !== '' ? $search : null,
            ],
        ]);
    }
}
