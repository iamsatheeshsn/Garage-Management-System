<?php

namespace App\Domain\WorkOrder\Services;

use App\Domain\Identity\Models\StaffUser;
use App\Domain\Identity\Services\RbacService;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Models\Tenant;
use App\Domain\Tenancy\Services\TenantSettingsService;
use App\Domain\WorkOrder\Enums\WorkOrderStatus;
use App\Domain\WorkOrder\Models\WorkOrder;
use App\Domain\WorkOrder\Models\WorkOrderStatusHistory;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class WorkOrderStateMachine
{
    /**
     * @return array<string, list<string>>
     */
    public function transitions(): array
    {
        return [
            'draft' => ['checked_in', 'cancelled'],
            'checked_in' => ['inspection', 'cancelled'],
            'inspection' => ['estimate_pending', 'in_progress', 'cancelled'],
            'estimate_pending' => ['awaiting_approval', 'approved', 'cancelled'],
            'awaiting_approval' => ['approved', 'rejected', 'cancelled'],
            'rejected' => ['estimate_pending', 'cancelled'],
            'approved' => ['parts_pending', 'in_progress'],
            'parts_pending' => ['in_progress', 'on_hold'],
            'in_progress' => ['parts_pending', 'qc', 'on_hold'],
            'on_hold' => ['in_progress', 'parts_pending', 'cancelled'],
            'qc' => ['in_progress', 'ready'],
            'ready' => ['invoiced', 'delivered'],
            'invoiced' => ['partially_paid', 'paid', 'delivered'],
            'partially_paid' => ['paid', 'delivered'],
            'paid' => ['delivered', 'closed'],
            'delivered' => ['closed'],
        ];
    }

    public function transition(WorkOrder $workOrder, string $to, ?StaffUser $actor = null, ?string $note = null): WorkOrder|JsonResponse
    {
        $from = $workOrder->status->value;
        $allowed = $this->transitions()[$from] ?? [];

        if (! in_array($to, $allowed, true)) {
            return ApiResponse::error(
                "Invalid transition from {$from} to {$to}.",
                'WO_INVALID_TRANSITION',
                422
            );
        }

        if ($to === 'ready') {
            $tenant = Tenant::query()->find($workOrder->tenant_id);
            $qcMandatory = $tenant
                ? (bool) app(TenantSettingsService::class)->get($tenant, 'qc.mandatory', true)
                : true;

            if ($qcMandatory && $from !== 'qc') {
                return ApiResponse::error(
                    'QC sign-off is required before ready for delivery.',
                    'QC_REQUIRED',
                    422
                );
            }

            if ($from === 'qc' && $actor && ! app(RbacService::class)->hasPermission($actor, 'work_orders.qc')) {
                return ApiResponse::error('QC permission required.', 'FORBIDDEN', 403);
            }
        }

        return DB::transaction(function () use ($workOrder, $from, $to, $actor, $note) {
            $workOrder->status = WorkOrderStatus::from($to);

            if ($to === 'checked_in' && ! $workOrder->checked_in_at) {
                $workOrder->checked_in_at = now();
            }
            if ($to === 'in_progress' && ! $workOrder->service_started_at) {
                $workOrder->service_started_at = now();
            }
            if ($to === 'ready') {
                $workOrder->ready_at = now();
                $workOrder->qc_passed_at = now();
                $workOrder->qc_by_staff_user_id = $actor?->id;
            }
            if ($to === 'delivered') {
                $workOrder->delivered_at = now();
            }
            if ($to === 'closed') {
                $workOrder->closed_at = now();
            }

            $workOrder->save();

            WorkOrderStatusHistory::query()->create([
                'tenant_id' => $workOrder->tenant_id,
                'work_order_id' => $workOrder->id,
                'from_status' => $from,
                'to_status' => $to,
                'changed_by_type' => 'staff_user',
                'changed_by_id' => $actor?->id,
                'note' => $note,
                'created_at' => now(),
            ]);

            return $workOrder->fresh(['lines', 'customer', 'vehicle', 'inspections']);
        });
    }
}
