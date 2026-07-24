<?php

namespace App\Domain\WorkOrder\Enums;

enum WorkOrderStatus: string
{
    case Draft = 'draft';
    case CheckedIn = 'checked_in';
    case Inspection = 'inspection';
    case EstimatePending = 'estimate_pending';
    case AwaitingApproval = 'awaiting_approval';
    case Rejected = 'rejected';
    case Approved = 'approved';
    case PartsPending = 'parts_pending';
    case InProgress = 'in_progress';
    case OnHold = 'on_hold';
    case Qc = 'qc';
    case Ready = 'ready';
    case Invoiced = 'invoiced';
    case PartiallyPaid = 'partially_paid';
    case Paid = 'paid';
    case Delivered = 'delivered';
    case Closed = 'closed';
    case Cancelled = 'cancelled';
    case Void = 'void';
}
