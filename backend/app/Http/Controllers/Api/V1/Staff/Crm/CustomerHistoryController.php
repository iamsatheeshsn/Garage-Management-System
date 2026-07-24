<?php

namespace App\Http\Controllers\Api\V1\Staff\Crm;

use App\Domain\Billing\Models\Invoice;
use App\Domain\Crm\Models\Customer;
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

class CustomerHistoryController extends Controller
{
    public function show(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = (int) $tenantContext->id();
        $customerUuid = is_string($request->query('customer_uuid')) ? trim($request->query('customer_uuid')) : '';
        $type = is_string($request->query('type')) ? trim($request->query('type')) : '';
        $from = is_string($request->query('from')) ? trim($request->query('from')) : '';
        $to = is_string($request->query('to')) ? trim($request->query('to')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $page = max(1, (int) $request->query('page', 1));
        $perPage = min(max(1, (int) $request->query('per_page', 10)), 50);

        if ($customerUuid === '') {
            return ApiResponse::error(
                'Select a customer to view history.',
                'VALIDATION_ERROR',
                422,
                ['customer_uuid' => ['Customer is required.']],
            );
        }

        $customer = Customer::query()
            ->withoutGlobalScope(\App\Domain\Tenancy\Scopes\TenantScope::class)
            ->where('tenant_id', $tenantId)
            ->where('uuid', $customerUuid)
            ->first();

        if (! $customer) {
            return ApiResponse::error('Customer not found.', 'NOT_FOUND', 404);
        }

        $fromDate = $from !== '' ? Carbon::parse($from)->startOfDay() : null;
        $toDate = $to !== '' ? Carbon::parse($to)->endOfDay() : null;

        $allowedTypes = ['appointment', 'work_order', 'invoice', 'vehicle'];
        if ($type !== '' && ! in_array($type, $allowedTypes, true)) {
            $type = '';
        }

        $events = collect();

        if ($type === '' || $type === 'appointment') {
            $events = $events->merge($this->appointmentEvents($tenantId, $customer->id, $fromDate, $toDate));
        }
        if ($type === '' || $type === 'work_order') {
            $events = $events->merge($this->workOrderEvents($tenantId, $customer->id, $fromDate, $toDate));
        }
        if ($type === '' || $type === 'invoice') {
            $events = $events->merge($this->invoiceEvents($tenantId, $customer->id, $fromDate, $toDate));
        }
        if ($type === '' || $type === 'vehicle') {
            $events = $events->merge($this->vehicleEvents($tenantId, $customer->id, $fromDate, $toDate));
        }

        if ($search !== '') {
            $term = mb_strtolower($search);
            $events = $events->filter(function (array $event) use ($term) {
                $hay = mb_strtolower(implode(' ', [
                    $event['title'] ?? '',
                    $event['subtitle'] ?? '',
                    $event['reference'] ?? '',
                    $event['status'] ?? '',
                    $event['vehicle_plate'] ?? '',
                ]));

                return str_contains($hay, $term);
            })->values();
        }

        $events = $events
            ->sortByDesc(fn (array $e) => $e['occurred_at'] ?? '')
            ->values();

        $absolute = [
            'appointments' => Appointment::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)->where('customer_id', $customer->id)->count(),
            'work_orders' => WorkOrder::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)->where('customer_id', $customer->id)->count(),
            'invoices' => Invoice::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)->where('customer_id', $customer->id)->count(),
            'vehicles' => Vehicle::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)->where('customer_id', $customer->id)->count(),
        ];
        $absolute['total'] = array_sum($absolute);

        $total = $events->count();
        $lastPage = max(1, (int) ceil($total / $perPage));
        $page = min($page, $lastPage);
        $slice = $events->slice(($page - 1) * $perPage, $perPage)->values();

        return ApiResponse::success([
            'customer' => [
                'uuid' => $customer->uuid,
                'display_name' => $customer->display_name,
                'customer_type' => $customer->customer_type,
                'phone' => $customer->phone,
                'email' => $customer->email,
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
                'customer_uuid' => $customerUuid,
                'type' => $type !== '' ? $type : null,
                'from' => $from !== '' ? $from : null,
                'to' => $to !== '' ? $to : null,
                'q' => $search !== '' ? $search : null,
            ],
        ]);
    }

    protected function appointmentEvents(int $tenantId, int $customerId, ?Carbon $from, ?Carbon $to): Collection
    {
        $q = Appointment::query()
            ->withoutGlobalScopes()
            ->with(['vehicle' => fn ($rel) => $rel->withoutGlobalScopes()])
            ->where('tenant_id', $tenantId)
            ->where('customer_id', $customerId);

        if ($from) {
            $q->where('scheduled_start', '>=', $from);
        }
        if ($to) {
            $q->where('scheduled_start', '<=', $to);
        }

        return $q->orderByDesc('scheduled_start')->limit(200)->get()->map(function (Appointment $a) {
            $status = $a->status instanceof \BackedEnum ? $a->status->value : (string) $a->status;
            $start = $a->scheduled_start?->toIso8601String();

            return [
                'id' => 'appointment:'.$a->uuid,
                'type' => 'appointment',
                'uuid' => $a->uuid,
                'reference' => null,
                'title' => 'Appointment',
                'subtitle' => $a->notes ?: 'Service appointment',
                'status' => $status,
                'occurred_at' => $start,
                'vehicle_plate' => $a->vehicle?->plate_no,
                'amount' => null,
                'href' => '/appointments',
            ];
        });
    }

    protected function workOrderEvents(int $tenantId, int $customerId, ?Carbon $from, ?Carbon $to): Collection
    {
        $q = WorkOrder::query()
            ->withoutGlobalScopes()
            ->with(['vehicle' => fn ($rel) => $rel->withoutGlobalScopes()])
            ->where('tenant_id', $tenantId)
            ->where('customer_id', $customerId);

        if ($from || $to) {
            $q->where(function ($inner) use ($from, $to) {
                $inner->where(function ($d) use ($from, $to) {
                    if ($from) {
                        $d->where('created_at', '>=', $from);
                    }
                    if ($to) {
                        $d->where('created_at', '<=', $to);
                    }
                });
            });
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
                'vehicle_plate' => $wo->vehicle?->plate_no,
                'amount' => null,
                'href' => '/work-orders/'.$wo->uuid,
            ];
        });
    }

    protected function invoiceEvents(int $tenantId, int $customerId, ?Carbon $from, ?Carbon $to): Collection
    {
        $q = Invoice::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('customer_id', $customerId);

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
                'vehicle_plate' => null,
                'amount' => (float) $inv->total,
                'href' => '/invoices',
            ];
        });
    }

    protected function vehicleEvents(int $tenantId, int $customerId, ?Carbon $from, ?Carbon $to): Collection
    {
        $q = Vehicle::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('customer_id', $customerId);

        if ($from) {
            $q->where('created_at', '>=', $from);
        }
        if ($to) {
            $q->where('created_at', '<=', $to);
        }

        return $q->orderByDesc('created_at')->limit(100)->get()->map(function (Vehicle $v) {
            $label = trim(implode(' ', array_filter([$v->make, $v->model, $v->year ? (string) $v->year : null])));

            return [
                'id' => 'vehicle:'.$v->uuid,
                'type' => 'vehicle',
                'uuid' => $v->uuid,
                'reference' => $v->plate_no,
                'title' => 'Vehicle registered',
                'subtitle' => $label !== '' ? $label : 'Vehicle on file',
                'status' => 'registered',
                'occurred_at' => $v->created_at?->toIso8601String(),
                'vehicle_plate' => $v->plate_no,
                'amount' => null,
                'href' => '/vehicles',
            ];
        });
    }

    protected function money(mixed $value): string
    {
        return number_format((float) $value, 2);
    }
}
