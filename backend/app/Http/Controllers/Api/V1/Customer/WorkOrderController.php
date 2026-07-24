<?php

namespace App\Http\Controllers\Api\V1\Customer;

use App\Domain\Identity\Models\CustomerUser;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Domain\WorkOrder\Models\WorkOrder;
use App\Http\Controllers\Api\V1\Customer\Concerns\ResolvesLinkedCustomer;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class WorkOrderController extends Controller
{
    use ResolvesLinkedCustomer;

    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        /** @var CustomerUser $user */
        $user = $request->user();
        $customer = $this->requireCustomer($user);
        if ($customer instanceof JsonResponse) {
            return $customer;
        }

        $rows = WorkOrder::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())
            ->where('customer_id', $customer->id)
            ->with('vehicle')
            ->orderByDesc('id')
            ->limit(50)
            ->get()
            ->map(fn (WorkOrder $w) => $this->transform($w, false));

        return ApiResponse::success($rows);
    }

    public function show(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        /** @var CustomerUser $user */
        $user = $request->user();
        $customer = $this->requireCustomer($user);
        if ($customer instanceof JsonResponse) {
            return $customer;
        }

        $wo = WorkOrder::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())
            ->where('customer_id', $customer->id)
            ->where('uuid', $uuid)
            ->with(['vehicle', 'lines', 'statusHistory' => fn ($q) => $q->orderByDesc('created_at')->limit(20)])
            ->first();

        if (! $wo) {
            return ApiResponse::error('Work order not found.', 'NOT_FOUND', 404);
        }

        return ApiResponse::success($this->transform($wo, true));
    }

    protected function transform(WorkOrder $w, bool $detail): array
    {
        $payload = [
            'uuid' => $w->uuid,
            'wo_number' => $w->wo_number,
            'status' => $w->status->value,
            'priority' => $w->priority,
            'complaint' => $w->complaint,
            'promised_at' => $w->promised_at?->toIso8601String(),
            'ready_at' => $w->ready_at?->toIso8601String(),
            'payment_status' => $w->payment_status,
            'vehicle' => $w->relationLoaded('vehicle') && $w->vehicle ? [
                'uuid' => $w->vehicle->uuid,
                'plate_no' => $w->vehicle->plate_no,
                'make' => $w->vehicle->make,
                'model' => $w->vehicle->model,
                'year' => $w->vehicle->year,
                'color' => $w->vehicle->color,
            ] : null,
        ];

        if ($detail) {
            $payload['checked_in_at'] = $w->checked_in_at?->toIso8601String();
            $payload['service_started_at'] = $w->service_started_at?->toIso8601String();
            $payload['odometer_in'] = $w->odometer_in;
            $payload['customer_notes'] = $w->customer_notes;
            $payload['delivered_at'] = $w->delivered_at?->toIso8601String();
            $payload['lines'] = $w->lines
                ->sortBy('sort_order')
                ->values()
                ->map(fn ($l) => [
                    'description' => $l->description,
                    'line_type' => $l->line_type,
                    'qty' => $l->qty,
                    'unit_price' => $l->unit_price,
                    'line_total' => $l->line_total,
                    'is_billable' => (bool) $l->is_billable,
                ]);
            $payload['timeline'] = $w->relationLoaded('statusHistory')
                ? $w->statusHistory->values()->map(fn ($h) => [
                    'from_status' => $h->from_status,
                    'to_status' => $h->to_status,
                    'note' => $h->note,
                    'at' => $h->created_at?->toIso8601String(),
                ])->all()
                : [];
        }

        return $payload;
    }
}
