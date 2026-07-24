<?php

namespace App\Http\Controllers\Api\V1\Staff\Crm;

use App\Domain\Billing\Models\Invoice;
use App\Domain\Scheduling\Models\Appointment;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Domain\Vehicle\Models\Vehicle;
use App\Domain\WorkOrder\Models\WorkOrder;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

class VehicleHistoryController extends Controller
{
    public function show(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = (int) $tenantContext->id();
        $vehicleUuid = is_string($request->query('vehicle_uuid')) ? trim($request->query('vehicle_uuid')) : '';
        $type = is_string($request->query('type')) ? trim($request->query('type')) : '';
        $from = is_string($request->query('from')) ? trim($request->query('from')) : '';
        $to = is_string($request->query('to')) ? trim($request->query('to')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $page = max(1, (int) $request->query('page', 1));
        $perPage = min(max(1, (int) $request->query('per_page', 10)), 50);

        if ($vehicleUuid === '') {
            return ApiResponse::error(
                'Select a vehicle to view history.',
                'VALIDATION_ERROR',
                422,
                ['vehicle_uuid' => ['Vehicle is required.']],
            );
        }

        $vehicle = Vehicle::query()
            ->withoutGlobalScope(\App\Domain\Tenancy\Scopes\TenantScope::class)
            ->with(['customer' => fn ($q) => $q->withoutGlobalScopes()])
            ->where('tenant_id', $tenantId)
            ->where('uuid', $vehicleUuid)
            ->first();

        if (! $vehicle) {
            return ApiResponse::error('Vehicle not found.', 'NOT_FOUND', 404);
        }

        $fromDate = $from !== '' ? Carbon::parse($from)->startOfDay() : null;
        $toDate = $to !== '' ? Carbon::parse($to)->endOfDay() : null;

        $allowedTypes = ['appointment', 'work_order', 'invoice', 'registration'];
        if ($type !== '' && ! in_array($type, $allowedTypes, true)) {
            $type = '';
        }

        $events = collect();

        if ($type === '' || $type === 'appointment') {
            $events = $events->merge($this->appointmentEvents($tenantId, $vehicle->id, $fromDate, $toDate));
        }
        if ($type === '' || $type === 'work_order') {
            $events = $events->merge($this->workOrderEvents($tenantId, $vehicle->id, $fromDate, $toDate));
        }
        if ($type === '' || $type === 'invoice') {
            $events = $events->merge($this->invoiceEvents($tenantId, $vehicle->id, $fromDate, $toDate));
        }
        if ($type === '' || $type === 'registration') {
            $events = $events->merge($this->registrationEvents($vehicle, $fromDate, $toDate));
        }

        if ($search !== '') {
            $term = mb_strtolower($search);
            $events = $events->filter(function (array $event) use ($term) {
                $hay = mb_strtolower(implode(' ', [
                    $event['title'] ?? '',
                    $event['subtitle'] ?? '',
                    $event['reference'] ?? '',
                    $event['status'] ?? '',
                    $event['customer_name'] ?? '',
                ]));

                return str_contains($hay, $term);
            })->values();
        }

        $events = $events
            ->sortByDesc(fn (array $e) => $e['occurred_at'] ?? '')
            ->values();

        $woIds = WorkOrder::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('vehicle_id', $vehicle->id)
            ->pluck('id');

        $absolute = [
            'appointments' => Appointment::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)->where('vehicle_id', $vehicle->id)->count(),
            'work_orders' => $woIds->count(),
            'invoices' => Invoice::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->whereIn('work_order_id', $woIds->isEmpty() ? [0] : $woIds->all())
                ->count(),
            'registration' => 1,
        ];
        $absolute['total'] = $absolute['appointments'] + $absolute['work_orders'] + $absolute['invoices'] + $absolute['registration'];

        $total = $events->count();
        $lastPage = max(1, (int) ceil($total / $perPage));
        $page = min($page, $lastPage);
        $slice = $events->slice(($page - 1) * $perPage, $perPage)->values();

        $label = trim(implode(' ', array_filter([
            $vehicle->make,
            $vehicle->model,
            $vehicle->year ? (string) $vehicle->year : null,
        ])));

        return ApiResponse::success([
            'vehicle' => [
                'uuid' => $vehicle->uuid,
                'plate_no' => $vehicle->plate_no,
                'vin' => $vehicle->vin,
                'make' => $vehicle->make,
                'model' => $vehicle->model,
                'year' => $vehicle->year,
                'color' => $vehicle->color,
                'fuel_type' => $vehicle->fuel_type,
                'odometer_unit' => $vehicle->odometer_unit,
                'last_odometer' => $vehicle->last_odometer !== null ? (float) $vehicle->last_odometer : null,
                'label' => $label !== '' ? $label : $vehicle->plate_no,
                'customer' => $vehicle->customer ? [
                    'uuid' => $vehicle->customer->uuid,
                    'display_name' => $vehicle->customer->display_name,
                    'phone' => $vehicle->customer->phone,
                ] : null,
            ],
            'events' => $slice,
            'summary' => $absolute,
        ], [
            'current_page' => $page,
            'last_page' => $lastPage,
            'total' => $total,
            'per_page' => $perPage,
            'summary' => $absolute,
            'filters' => [
                'vehicle_uuid' => $vehicleUuid,
                'type' => $type !== '' ? $type : null,
                'from' => $from !== '' ? $from : null,
                'to' => $to !== '' ? $to : null,
                'q' => $search !== '' ? $search : null,
            ],
        ]);
    }

    protected function appointmentEvents(int $tenantId, int $vehicleId, ?Carbon $from, ?Carbon $to): Collection
    {
        $q = Appointment::query()
            ->withoutGlobalScopes()
            ->with(['customer' => fn ($rel) => $rel->withoutGlobalScopes()])
            ->where('tenant_id', $tenantId)
            ->where('vehicle_id', $vehicleId);

        if ($from) {
            $q->where('scheduled_start', '>=', $from);
        }
        if ($to) {
            $q->where('scheduled_start', '<=', $to);
        }

        return $q->orderByDesc('scheduled_start')->limit(200)->get()->map(function (Appointment $a) {
            $status = $a->status instanceof \BackedEnum ? $a->status->value : (string) $a->status;

            return [
                'id' => 'appointment:'.$a->uuid,
                'type' => 'appointment',
                'uuid' => $a->uuid,
                'reference' => null,
                'title' => 'Appointment',
                'subtitle' => $a->notes ?: 'Service appointment',
                'status' => $status,
                'occurred_at' => $a->scheduled_start?->toIso8601String(),
                'customer_name' => $a->customer?->display_name,
                'amount' => null,
                'odometer' => null,
                'href' => '/appointments',
            ];
        });
    }

    protected function workOrderEvents(int $tenantId, int $vehicleId, ?Carbon $from, ?Carbon $to): Collection
    {
        $q = WorkOrder::query()
            ->withoutGlobalScopes()
            ->with(['customer' => fn ($rel) => $rel->withoutGlobalScopes()])
            ->where('tenant_id', $tenantId)
            ->where('vehicle_id', $vehicleId);

        if ($from) {
            $q->where('created_at', '>=', $from);
        }
        if ($to) {
            $q->where('created_at', '<=', $to);
        }

        return $q->orderByDesc('created_at')->limit(200)->get()->map(function (WorkOrder $wo) {
            $status = $wo->status instanceof \BackedEnum ? $wo->status->value : (string) $wo->status;
            $when = ($wo->checked_in_at ?? $wo->created_at)?->toIso8601String();

            return [
                'id' => 'work_order:'.$wo->uuid,
                'type' => 'work_order',
                'uuid' => $wo->uuid,
                'reference' => $wo->wo_number,
                'title' => 'Work order '.$wo->wo_number,
                'subtitle' => $wo->complaint ?: ($wo->customer_notes ?: 'Job card'),
                'status' => $status,
                'occurred_at' => $when,
                'customer_name' => $wo->customer?->display_name,
                'amount' => null,
                'odometer' => $wo->odometer_in !== null ? (float) $wo->odometer_in : null,
                'href' => '/work-orders/'.$wo->uuid,
            ];
        });
    }

    protected function invoiceEvents(int $tenantId, int $vehicleId, ?Carbon $from, ?Carbon $to): Collection
    {
        $woIds = WorkOrder::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('vehicle_id', $vehicleId)
            ->pluck('id');

        if ($woIds->isEmpty()) {
            return collect();
        }

        $q = Invoice::query()
            ->withoutGlobalScopes()
            ->with(['customer' => fn ($rel) => $rel->withoutGlobalScopes()])
            ->where('tenant_id', $tenantId)
            ->whereIn('work_order_id', $woIds->all());

        if ($from) {
            $q->whereDate('invoice_date', '>=', $from->toDateString());
        }
        if ($to) {
            $q->whereDate('invoice_date', '<=', $to->toDateString());
        }

        return $q->orderByDesc('invoice_date')->limit(200)->get()->map(function (Invoice $inv) {
            $when = $inv->posted_at?->toIso8601String()
                ?? ($inv->invoice_date?->startOfDay()->toIso8601String())
                ?? $inv->created_at?->toIso8601String();

            return [
                'id' => 'invoice:'.$inv->uuid,
                'type' => 'invoice',
                'uuid' => $inv->uuid,
                'reference' => $inv->invoice_number,
                'title' => 'Invoice '.$inv->invoice_number,
                'subtitle' => 'Total '.$this->money($inv->total).' · Due '.$this->money($inv->amount_due),
                'status' => (string) $inv->status,
                'occurred_at' => $when,
                'customer_name' => $inv->customer?->display_name,
                'amount' => (float) $inv->total,
                'odometer' => null,
                'href' => '/invoices',
            ];
        });
    }

    protected function registrationEvents(Vehicle $vehicle, ?Carbon $from, ?Carbon $to): Collection
    {
        $created = $vehicle->created_at;
        if ($from && $created && $created->lt($from)) {
            return collect();
        }
        if ($to && $created && $created->gt($to)) {
            return collect();
        }

        $label = trim(implode(' ', array_filter([
            $vehicle->make,
            $vehicle->model,
            $vehicle->year ? (string) $vehicle->year : null,
        ])));

        return collect([[
            'id' => 'registration:'.$vehicle->uuid,
            'type' => 'registration',
            'uuid' => $vehicle->uuid,
            'reference' => $vehicle->plate_no,
            'title' => 'Vehicle registered',
            'subtitle' => $label !== '' ? $label : 'Added to garage register',
            'status' => 'registered',
            'occurred_at' => $created?->toIso8601String(),
            'customer_name' => $vehicle->customer?->display_name,
            'amount' => null,
            'odometer' => $vehicle->last_odometer !== null ? (float) $vehicle->last_odometer : null,
            'href' => '/vehicles',
        ]]);
    }

    protected function money(mixed $value): string
    {
        return number_format((float) $value, 2);
    }
}
