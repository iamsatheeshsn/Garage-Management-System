<?php

namespace App\Domain\Workflow\Services;

use App\Domain\WorkOrder\Enums\WorkOrderStatus;
use App\Domain\Workflow\Enums\WorkflowStage;

class WorkflowStageMapper
{
    public function stageForStatus(WorkOrderStatus|string $status): WorkflowStage
    {
        $value = $status instanceof WorkOrderStatus ? $status->value : $status;

        return match ($value) {
            'draft', 'checked_in', 'inspection' => WorkflowStage::Inspection,
            'estimate_pending', 'awaiting_approval', 'rejected', 'approved' => WorkflowStage::WorkOrder,
            'parts_pending' => WorkflowStage::Parts,
            'in_progress', 'on_hold' => WorkflowStage::Service,
            'qc' => WorkflowStage::Qa,
            'ready', 'invoiced', 'partially_paid', 'paid' => WorkflowStage::Billing,
            'delivered' => WorkflowStage::Delivery,
            'closed' => WorkflowStage::Closed,
            'cancelled', 'void' => WorkflowStage::Closed,
            default => WorkflowStage::WorkOrder,
        };
    }

    /**
     * WO statuses that appear in a board column.
     *
     * @return list<string>
     */
    public function statusesForStage(WorkflowStage $stage): array
    {
        return match ($stage) {
            WorkflowStage::Appointments => [],
            WorkflowStage::Inspection => ['draft', 'checked_in', 'inspection'],
            WorkflowStage::WorkOrder => ['estimate_pending', 'awaiting_approval', 'rejected', 'approved'],
            WorkflowStage::Parts => ['parts_pending'],
            WorkflowStage::Service => ['in_progress', 'on_hold'],
            WorkflowStage::Qa => ['qc'],
            WorkflowStage::Billing => ['ready', 'invoiced', 'partially_paid', 'paid'],
            WorkflowStage::Delivery => ['delivered'],
            WorkflowStage::Closed => ['closed', 'cancelled', 'void'],
        };
    }
}
