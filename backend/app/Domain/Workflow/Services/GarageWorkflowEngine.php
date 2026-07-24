<?php

namespace App\Domain\Workflow\Services;

use App\Domain\Billing\Models\Invoice;
use App\Domain\Billing\Services\InvoiceService;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Inventory\Models\Part;
use App\Domain\Inventory\Services\StockService;
use App\Domain\Scheduling\Enums\AppointmentStatus;
use App\Domain\Scheduling\Models\Appointment;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\WorkOrder\Enums\WorkOrderStatus;
use App\Domain\WorkOrder\Models\WorkOrder;
use App\Domain\WorkOrder\Models\WorkOrderInspection;
use App\Domain\WorkOrder\Models\WorkOrderLine;
use App\Domain\WorkOrder\Services\WorkOrderStateMachine;
use App\Domain\Workflow\Enums\WorkflowStage;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class GarageWorkflowEngine
{
    public function __construct(
        protected WorkOrderStateMachine $stateMachine,
        protected WorkflowStageMapper $mapper,
        protected InvoiceService $invoices,
        protected StockService $stock,
    ) {}

    /**
     * @return list<array{code: string, label: string, description: string}>
     */
    public function stageCatalog(): array
    {
        return collect(WorkflowStage::pipeline())
            ->map(fn (WorkflowStage $s) => [
                'code' => $s->value,
                'label' => $s->label(),
                'description' => $s->description(),
            ])
            ->values()
            ->all();
    }

    /**
     * Floor board: appointments + WO cards grouped by pipeline stage.
     *
     * @return array{stages: list<array<string, mixed>>, generated_at: string}
     */
    public function board(int $tenantId, ?int $branchId = null): array
    {
        $stages = [];

        foreach (WorkflowStage::pipeline() as $stage) {
            $cards = [];

            if ($stage === WorkflowStage::Appointments) {
                $q = Appointment::query()->withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->whereIn('status', [
                        AppointmentStatus::Requested->value,
                        AppointmentStatus::Confirmed->value,
                    ])
                    ->with([
                        'customer' => fn ($rel) => $rel->withoutGlobalScopes(),
                        'vehicle' => fn ($rel) => $rel->withoutGlobalScopes(),
                    ])
                    ->orderBy('scheduled_start');

                if ($branchId) {
                    $q->where('branch_id', $branchId);
                }

                foreach ($q->limit(100)->get() as $appt) {
                    $cards[] = [
                        'type' => 'appointment',
                        'uuid' => $appt->uuid,
                        'title' => $appt->customer?->display_name ?: 'Appointment',
                        'subtitle' => $appt->vehicle?->plate_no,
                        'status' => $appt->status->value,
                        'scheduled_start' => $appt->scheduled_start?->toIso8601String(),
                        'notes' => $appt->notes,
                        'customer' => $appt->customer ? [
                            'uuid' => $appt->customer->uuid,
                            'display_name' => $appt->customer->display_name,
                            'phone' => $appt->customer->phone ?? null,
                        ] : null,
                        'vehicle' => $appt->vehicle ? [
                            'uuid' => $appt->vehicle->uuid,
                            'plate_no' => $appt->vehicle->plate_no,
                            'make' => $appt->vehicle->make ?? null,
                            'model' => $appt->vehicle->model ?? null,
                        ] : null,
                        'actions' => $this->appointmentActions($appt),
                    ];
                }
            } else {
                $statuses = $this->mapper->statusesForStage($stage);
                $q = WorkOrder::query()->withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->whereIn('status', $statuses)
                    ->with([
                        'customer' => fn ($rel) => $rel->withoutGlobalScopes(),
                        'vehicle' => fn ($rel) => $rel->withoutGlobalScopes(),
                    ])
                    ->orderByDesc('id');

                if ($branchId) {
                    $q->where('branch_id', $branchId);
                }

                foreach ($q->limit(100)->get() as $wo) {
                    $cards[] = $this->cardForWorkOrder($wo);
                }
            }

            $stages[] = [
                'code' => $stage->value,
                'label' => $stage->label(),
                'description' => $stage->description(),
                'count' => count($cards),
                'cards' => $cards,
            ];
        }

        $summary = [
            'total' => collect($stages)->sum('count'),
            'appointments' => (int) data_get(
                collect($stages)->firstWhere('code', WorkflowStage::Appointments->value),
                'count',
                0
            ),
            'in_shop' => collect($stages)
                ->whereIn('code', [
                    WorkflowStage::Inspection->value,
                    WorkflowStage::WorkOrder->value,
                    WorkflowStage::Parts->value,
                    WorkflowStage::Service->value,
                    WorkflowStage::Qa->value,
                ])
                ->sum('count'),
            'billing' => (int) data_get(
                collect($stages)->firstWhere('code', WorkflowStage::Billing->value),
                'count',
                0
            ),
            'delivery' => (int) data_get(
                collect($stages)->firstWhere('code', WorkflowStage::Delivery->value),
                'count',
                0
            ),
        ];

        return [
            'stages' => $stages,
            'summary' => $summary,
            'pipeline' => $this->stageCatalog(),
            'generated_at' => now()->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function snapshot(WorkOrder $wo): array
    {
        $stage = $this->mapper->stageForStatus($wo->status);
        $history = [];
        if ($wo->relationLoaded('statusHistory')) {
            $history = $wo->statusHistory
                ->sortByDesc('created_at')
                ->take(12)
                ->values()
                ->map(fn ($h) => [
                    'from_status' => $h->from_status,
                    'to_status' => $h->to_status,
                    'note' => $h->note,
                    'created_at' => $h->created_at?->toIso8601String(),
                ])
                ->all();
        }

        return [
            'work_order' => $this->transformWorkOrder($wo),
            'stage' => [
                'code' => $stage->value,
                'label' => $stage->label(),
                'description' => $stage->description(),
            ],
            'pipeline' => $this->stageCatalog(),
            'available_actions' => $this->availableActions($wo),
            'status_history' => $history,
        ];
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    public function runAction(WorkOrder $wo, string $action, StaffUser $actor, array $payload = []): WorkOrder|Invoice|JsonResponse
    {
        return match ($action) {
            'start_inspection' => $this->startInspection($wo, $actor, $payload),
            'complete_inspection' => $this->completeInspection($wo, $actor, $payload),
            'plan_job' => $this->planJob($wo, $actor, $payload),
            'approve_estimate' => $this->approveEstimate($wo, $actor, $payload),
            'request_parts' => $this->requestParts($wo, $actor, $payload),
            'issue_part' => $this->issuePart($wo, $actor, $payload),
            'parts_ready' => $this->partsReady($wo, $actor, $payload),
            'start_service' => $this->startService($wo, $actor, $payload),
            'submit_qa' => $this->submitQa($wo, $actor, $payload),
            'pass_qa' => $this->passQa($wo, $actor, $payload),
            'fail_qa' => $this->failQa($wo, $actor, $payload),
            'create_invoice' => $this->createInvoice($wo, $actor),
            'deliver' => $this->deliver($wo, $actor, $payload),
            'close' => $this->close($wo, $actor, $payload),
            default => ApiResponse::error('Unknown workflow action.', 'UNKNOWN_ACTION', 422),
        };
    }

    /**
     * @return list<array{code: string, label: string}>
     */
    public function availableActions(WorkOrder $wo): array
    {
        $status = $wo->status->value;
        $actions = [];

        $map = [
            'draft' => [['start_inspection', 'Start inspection']],
            'checked_in' => [['start_inspection', 'Start inspection']],
            'inspection' => [['complete_inspection', 'Complete inspection']],
            'estimate_pending' => [
                ['plan_job', 'Send for approval'],
                ['approve_estimate', 'Approve (in person)'],
                ['start_service', 'Skip to service'],
            ],
            'awaiting_approval' => [['approve_estimate', 'Record approval']],
            'rejected' => [['plan_job', 'Revise estimate']],
            'approved' => [
                ['request_parts', 'Request parts'],
                ['start_service', 'Start service'],
            ],
            'parts_pending' => [
                ['issue_part', 'Issue part'],
                ['parts_ready', 'Parts ready → service'],
            ],
            'in_progress' => [
                ['request_parts', 'Need more parts'],
                ['submit_qa', 'Submit for QA'],
            ],
            'on_hold' => [['start_service', 'Resume service']],
            'qc' => [
                ['pass_qa', 'QA pass'],
                ['fail_qa', 'QA fail (rework)'],
            ],
            'ready' => [
                ['create_invoice', 'Create invoice'],
                ['deliver', 'Mark delivered'],
            ],
            'invoiced' => [['deliver', 'Mark delivered']],
            'partially_paid' => [['deliver', 'Mark delivered']],
            'paid' => [
                ['deliver', 'Mark delivered'],
                ['close', 'Close job'],
            ],
            'delivered' => [['close', 'Close job']],
        ];

        foreach ($map[$status] ?? [] as [$code, $label]) {
            $actions[] = ['code' => $code, 'label' => $label];
        }

        return $actions;
    }

    protected function startInspection(WorkOrder $wo, StaffUser $actor, array $payload): WorkOrder|JsonResponse
    {
        if (! in_array($wo->status->value, ['draft', 'checked_in'], true)) {
            return ApiResponse::error('Inspection can only start from check-in.', 'INVALID_STAGE', 422);
        }

        if ($wo->status === WorkOrderStatus::Draft) {
            $r = $this->stateMachine->transition($wo, 'checked_in', $actor, $payload['note'] ?? 'Workflow check-in');
            if ($r instanceof JsonResponse) {
                return $r;
            }
            $wo = $r;
        }

        return $this->stateMachine->transition($wo, 'inspection', $actor, $payload['note'] ?? 'Inspection started');
    }

    protected function completeInspection(WorkOrder $wo, StaffUser $actor, array $payload): WorkOrder|JsonResponse
    {
        if ($wo->status !== WorkOrderStatus::Inspection) {
            return ApiResponse::error('Work order is not in inspection.', 'INVALID_STAGE', 422);
        }

        return DB::transaction(function () use ($wo, $actor, $payload) {
            $wo->inspection_notes = $payload['inspection_notes'] ?? $wo->inspection_notes;
            $wo->inspection_completed_at = now();
            if (! empty($payload['complaint'])) {
                $wo->complaint = $payload['complaint'];
            }
            $wo->save();

            foreach ($payload['checklist'] ?? [] as $item) {
                if (empty($item['label'])) {
                    continue;
                }
                WorkOrderInspection::query()->create([
                    'uuid' => (string) Str::uuid(),
                    'tenant_id' => $wo->tenant_id,
                    'work_order_id' => $wo->id,
                    'item_code' => $item['item_code'] ?? null,
                    'label' => $item['label'],
                    'result' => $item['result'] ?? 'ok',
                    'notes' => $item['notes'] ?? null,
                    'inspected_by' => $actor->id,
                ]);
            }

            $next = ($payload['needs_estimate'] ?? true) ? 'estimate_pending' : 'in_progress';

            return $this->stateMachine->transition(
                $wo->fresh(),
                $next,
                $actor,
                $payload['note'] ?? 'Inspection completed'
            );
        });
    }

    protected function planJob(WorkOrder $wo, StaffUser $actor, array $payload): WorkOrder|JsonResponse
    {
        if ($wo->status === WorkOrderStatus::Rejected) {
            return $this->stateMachine->transition($wo, 'estimate_pending', $actor, $payload['note'] ?? 'Estimate revised');
        }

        if ($wo->status === WorkOrderStatus::EstimatePending) {
            return $this->stateMachine->transition($wo, 'awaiting_approval', $actor, $payload['note'] ?? 'Awaiting customer approval');
        }

        return ApiResponse::error('Cannot plan job from current status.', 'INVALID_STAGE', 422);
    }

    protected function approveEstimate(WorkOrder $wo, StaffUser $actor, array $payload): WorkOrder|JsonResponse
    {
        if ($wo->status === WorkOrderStatus::EstimatePending) {
            $r = $this->stateMachine->transition($wo, 'approved', $actor, $payload['note'] ?? 'Approved in person');
            if ($r instanceof JsonResponse) {
                return $r;
            }
            $wo = $r;
        } elseif ($wo->status === WorkOrderStatus::AwaitingApproval) {
            $r = $this->stateMachine->transition($wo, 'approved', $actor, $payload['note'] ?? 'Customer approved');
            if ($r instanceof JsonResponse) {
                return $r;
            }
            $wo = $r;
        } else {
            return ApiResponse::error('Nothing to approve in current status.', 'INVALID_STAGE', 422);
        }

        if ($payload['start_service'] ?? false) {
            return $this->stateMachine->transition($wo, 'in_progress', $actor, 'Service started after approval');
        }

        if ($payload['request_parts'] ?? false) {
            return $this->stateMachine->transition($wo, 'parts_pending', $actor, 'Parts requested after approval');
        }

        return $wo;
    }

    protected function requestParts(WorkOrder $wo, StaffUser $actor, array $payload): WorkOrder|JsonResponse
    {
        if (! in_array($wo->status->value, ['approved', 'in_progress'], true)) {
            return ApiResponse::error('Parts can only be requested from approved/service.', 'INVALID_STAGE', 422);
        }

        return $this->stateMachine->transition($wo, 'parts_pending', $actor, $payload['note'] ?? 'Parts pending');
    }

    protected function issuePart(WorkOrder $wo, StaffUser $actor, array $payload): WorkOrder|JsonResponse
    {
        if ($wo->status !== WorkOrderStatus::PartsPending && $wo->status !== WorkOrderStatus::InProgress) {
            return ApiResponse::error('Issue parts from parts or service stage.', 'INVALID_STAGE', 422);
        }

        $partUuid = $payload['part_uuid'] ?? null;
        $qty = (float) ($payload['qty'] ?? 0);
        if (! $partUuid || $qty <= 0) {
            return ApiResponse::error('part_uuid and positive qty are required.', 'VALIDATION_ERROR', 422);
        }

        $part = Part::query()->withoutGlobalScopes()
            ->where('tenant_id', $wo->tenant_id)
            ->where('uuid', $partUuid)
            ->first();

        if (! $part) {
            return ApiResponse::error('Part not found.', 'PART_NOT_FOUND', 404);
        }

        $result = $this->stock->issueToWorkOrder(
            $wo->tenant_id,
            $wo->branch_id,
            $part,
            $qty,
            $wo->id,
            $actor->id
        );

        if ($result instanceof JsonResponse) {
            return $result;
        }

        $unitPrice = (float) ($payload['unit_price'] ?? $part->default_sell_price);
        $lineTotal = $qty * $unitPrice;

        WorkOrderLine::query()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $wo->tenant_id,
            'work_order_id' => $wo->id,
            'line_type' => 'part',
            'part_id' => $part->id,
            'description' => $payload['description'] ?? $part->name,
            'qty' => $qty,
            'unit_price' => $unitPrice,
            'unit_cost' => $result->avg_unit_cost,
            'tax_amount' => 0,
            'line_total' => $lineTotal,
            'is_billable' => true,
            'sort_order' => (int) $wo->lines()->count(),
        ]);

        return $wo->fresh(['lines', 'customer', 'vehicle', 'inspections']);
    }

    protected function partsReady(WorkOrder $wo, StaffUser $actor, array $payload): WorkOrder|JsonResponse
    {
        if ($wo->status !== WorkOrderStatus::PartsPending) {
            return ApiResponse::error('Parts are not pending.', 'INVALID_STAGE', 422);
        }

        return $this->stateMachine->transition($wo, 'in_progress', $actor, $payload['note'] ?? 'Parts ready');
    }

    protected function startService(WorkOrder $wo, StaffUser $actor, array $payload): WorkOrder|JsonResponse
    {
        $from = $wo->status->value;

        if ($from === 'on_hold') {
            return $this->stateMachine->transition($wo, 'in_progress', $actor, $payload['note'] ?? 'Resumed');
        }

        if (in_array($from, ['estimate_pending', 'approved'], true)) {
            return $this->stateMachine->transition($wo, 'in_progress', $actor, $payload['note'] ?? 'Service started');
        }

        if ($from === 'inspection') {
            return $this->stateMachine->transition($wo, 'in_progress', $actor, $payload['note'] ?? 'Direct to service');
        }

        return ApiResponse::error('Cannot start service from current status.', 'INVALID_STAGE', 422);
    }

    protected function submitQa(WorkOrder $wo, StaffUser $actor, array $payload): WorkOrder|JsonResponse
    {
        if ($wo->status !== WorkOrderStatus::InProgress) {
            return ApiResponse::error('Submit QA from service (in progress).', 'INVALID_STAGE', 422);
        }

        return $this->stateMachine->transition($wo, 'qc', $actor, $payload['note'] ?? 'Submitted for QA');
    }

    protected function passQa(WorkOrder $wo, StaffUser $actor, array $payload): WorkOrder|JsonResponse
    {
        if ($wo->status !== WorkOrderStatus::Qc) {
            return ApiResponse::error('QA pass requires QC stage.', 'INVALID_STAGE', 422);
        }

        if (! empty($payload['qa_notes'])) {
            $wo->qa_notes = $payload['qa_notes'];
            $wo->save();
        }

        return $this->stateMachine->transition($wo, 'ready', $actor, $payload['note'] ?? 'QA passed');
    }

    protected function failQa(WorkOrder $wo, StaffUser $actor, array $payload): WorkOrder|JsonResponse
    {
        if ($wo->status !== WorkOrderStatus::Qc) {
            return ApiResponse::error('QA fail requires QC stage.', 'INVALID_STAGE', 422);
        }

        if (! empty($payload['qa_notes'])) {
            $wo->qa_notes = $payload['qa_notes'];
            $wo->save();
        }

        return $this->stateMachine->transition($wo, 'in_progress', $actor, $payload['note'] ?? 'QA failed — rework');
    }

    protected function createInvoice(WorkOrder $wo, StaffUser $actor): Invoice|JsonResponse
    {
        return $this->invoices->createFromWorkOrder($wo->load('lines'));
    }

    protected function deliver(WorkOrder $wo, StaffUser $actor, array $payload): WorkOrder|JsonResponse
    {
        if (! in_array($wo->status->value, ['ready', 'invoiced', 'partially_paid', 'paid'], true)) {
            return ApiResponse::error('Delivery not allowed from current status.', 'INVALID_STAGE', 422);
        }

        return $this->stateMachine->transition($wo, 'delivered', $actor, $payload['note'] ?? 'Vehicle delivered');
    }

    protected function close(WorkOrder $wo, StaffUser $actor, array $payload): WorkOrder|JsonResponse
    {
        if (! in_array($wo->status->value, ['delivered', 'paid'], true)) {
            return ApiResponse::error('Close only after delivery (or paid).', 'INVALID_STAGE', 422);
        }

        if ($wo->status === WorkOrderStatus::Paid) {
            $r = $this->stateMachine->transition($wo, 'delivered', $actor, 'Auto-deliver before close');
            if ($r instanceof JsonResponse) {
                return $r;
            }
            $wo = $r;
        }

        return $this->stateMachine->transition($wo, 'closed', $actor, $payload['note'] ?? 'Job closed');
    }

    /**
     * @return list<array{code: string, label: string}>
     */
    protected function appointmentActions(Appointment $appt): array
    {
        $actions = [];
        if ($appt->status === AppointmentStatus::Requested) {
            $actions[] = ['code' => 'confirm', 'label' => 'Confirm'];
        }
        if (in_array($appt->status, [AppointmentStatus::Requested, AppointmentStatus::Confirmed], true)) {
            $actions[] = ['code' => 'check_in', 'label' => 'Check in → WO'];
        }

        return $actions;
    }

    /**
     * @return array<string, mixed>
     */
    protected function cardForWorkOrder(WorkOrder $wo): array
    {
        $stage = $this->mapper->stageForStatus($wo->status);

        return [
            'type' => 'work_order',
            'uuid' => $wo->uuid,
            'wo_number' => $wo->wo_number,
            'title' => $wo->customer?->display_name ?: $wo->wo_number,
            'subtitle' => $wo->vehicle?->plate_no,
            'status' => $wo->status->value,
            'stage' => $stage->value,
            'priority' => $wo->priority,
            'complaint' => $wo->complaint,
            'promised_at' => $wo->promised_at?->toIso8601String(),
            'is_overdue' => $wo->promised_at
                && $wo->promised_at->isPast()
                && ! in_array($wo->status, [
                    WorkOrderStatus::Delivered,
                    WorkOrderStatus::Closed,
                    WorkOrderStatus::Cancelled,
                    WorkOrderStatus::Void,
                ], true),
            'customer' => $wo->customer ? [
                'uuid' => $wo->customer->uuid,
                'display_name' => $wo->customer->display_name,
                'phone' => $wo->customer->phone ?? null,
            ] : null,
            'vehicle' => $wo->vehicle ? [
                'uuid' => $wo->vehicle->uuid,
                'plate_no' => $wo->vehicle->plate_no,
                'make' => $wo->vehicle->make ?? null,
                'model' => $wo->vehicle->model ?? null,
            ] : null,
            'actions' => array_values(array_filter(
                $this->availableActions($wo),
                fn (array $a) => $a['code'] !== 'issue_part'
            )),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    protected function transformWorkOrder(WorkOrder $wo): array
    {
        $lines = $wo->relationLoaded('lines') ? $wo->lines : collect();
        $subtotal = $lines->sum(fn ($l) => (float) $l->line_total);

        return [
            'uuid' => $wo->uuid,
            'wo_number' => $wo->wo_number,
            'status' => $wo->status->value,
            'priority' => $wo->priority,
            'complaint' => $wo->complaint,
            'advisor_notes' => $wo->advisor_notes,
            'customer_notes' => $wo->customer_notes,
            'odometer_in' => $wo->odometer_in,
            'promised_at' => $wo->promised_at?->toIso8601String(),
            'checked_in_at' => $wo->checked_in_at?->toIso8601String(),
            'inspection_notes' => $wo->inspection_notes,
            'inspection_completed_at' => $wo->inspection_completed_at?->toIso8601String(),
            'service_started_at' => $wo->service_started_at?->toIso8601String(),
            'qa_notes' => $wo->qa_notes,
            'ready_at' => $wo->ready_at?->toIso8601String(),
            'delivered_at' => $wo->delivered_at?->toIso8601String(),
            'payment_status' => $wo->payment_status,
            'lines_total' => round((float) $subtotal, 2),
            'customer' => $wo->customer ? [
                'uuid' => $wo->customer->uuid,
                'display_name' => $wo->customer->display_name,
                'phone' => $wo->customer->phone ?? null,
            ] : null,
            'vehicle' => $wo->vehicle ? [
                'uuid' => $wo->vehicle->uuid,
                'plate_no' => $wo->vehicle->plate_no,
                'make' => $wo->vehicle->make ?? null,
                'model' => $wo->vehicle->model ?? null,
            ] : null,
            'lines' => $wo->relationLoaded('lines')
                ? $wo->lines->map(fn ($l) => [
                    'uuid' => $l->uuid,
                    'line_type' => $l->line_type,
                    'description' => $l->description,
                    'qty' => $l->qty,
                    'unit_price' => $l->unit_price,
                    'tax_amount' => $l->tax_amount,
                    'line_total' => $l->line_total,
                    'is_billable' => $l->is_billable,
                ])->values()
                : null,
            'inspections' => $wo->relationLoaded('inspections')
                ? $wo->inspections->map(fn ($i) => [
                    'label' => $i->label,
                    'result' => $i->result,
                    'notes' => $i->notes,
                ])->values()
                : null,
        ];
    }
}
