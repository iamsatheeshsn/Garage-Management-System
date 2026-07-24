<?php

namespace App\Domain\Organization\Enums;

enum BranchStatus: string
{
    case Active = 'active';
    case Inactive = 'inactive';

    public function allowsOperations(): bool
    {
        return $this === self::Active;
    }
}
