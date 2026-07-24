<?php

namespace App\Domain\Workflow\Enums;

/**
 * Customer-facing / floor-board pipeline stages.
 * Maps onto finer WorkOrderStatus values internally.
 */
enum WorkflowStage: string
{
    case Appointments = 'appointments';
    case Inspection = 'inspection';
    case WorkOrder = 'work_order';
    case Parts = 'parts';
    case Service = 'service';
    case Qa = 'qa';
    case Billing = 'billing';
    case Delivery = 'delivery';
    case Closed = 'closed';

    public function label(): string
    {
        return match ($this) {
            self::Appointments => 'Appointments',
            self::Inspection => 'Inspection',
            self::WorkOrder => 'Work order',
            self::Parts => 'Parts',
            self::Service => 'Service',
            self::Qa => 'QA',
            self::Billing => 'Billing',
            self::Delivery => 'Delivery',
            self::Closed => 'Closed',
        };
    }

    public function description(): string
    {
        return match ($this) {
            self::Appointments => 'Booked / confirmed visits awaiting check-in',
            self::Inspection => 'Intake diagnosis and checklist',
            self::WorkOrder => 'Job planned / estimate / approval',
            self::Parts => 'Parts reservation and issue',
            self::Service => 'Repair and service execution',
            self::Qa => 'Supervisor quality sign-off',
            self::Billing => 'Invoice and payment',
            self::Delivery => 'Ready / handed to customer',
            self::Closed => 'Completed jobs',
        };
    }

    /**
     * Ordered happy-path pipeline (excludes Closed terminal bucket).
     *
     * @return list<self>
     */
    public static function pipeline(): array
    {
        return [
            self::Appointments,
            self::Inspection,
            self::WorkOrder,
            self::Parts,
            self::Service,
            self::Qa,
            self::Billing,
            self::Delivery,
        ];
    }
}
