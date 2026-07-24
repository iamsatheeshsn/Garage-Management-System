<?php

namespace App\Domain\Scheduling\Enums;

enum AppointmentStatus: string
{
    case Requested = 'requested';
    case Confirmed = 'confirmed';
    case CheckedIn = 'checked_in';
    case NoShow = 'no_show';
    case Cancelled = 'cancelled';
    case Completed = 'completed';
}
