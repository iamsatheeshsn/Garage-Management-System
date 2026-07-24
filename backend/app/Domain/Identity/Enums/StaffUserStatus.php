<?php

namespace App\Domain\Identity\Enums;

enum StaffUserStatus: string
{
    case Invited = 'invited';
    case Active = 'active';
    case Disabled = 'disabled';
}
