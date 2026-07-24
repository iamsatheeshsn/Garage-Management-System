<?php

namespace App\Domain\Tenancy\Enums;

enum TenantStatus: string
{
    case Trial = 'trial';
    case Active = 'active';
    case PastDue = 'past_due';
    case Suspended = 'suspended';
    case Cancelled = 'cancelled';
    case Archived = 'archived';

    public function allowsAccess(): bool
    {
        return in_array($this, [self::Trial, self::Active, self::PastDue], true);
    }

    public function allowsWrites(): bool
    {
        return in_array($this, [self::Trial, self::Active], true);
    }
}
