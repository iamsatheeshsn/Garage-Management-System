<?php

namespace App\Models;

/**
 * @deprecated Use realm-specific models:
 * - App\Domain\Identity\Models\StaffUser
 * - App\Domain\Identity\Models\CustomerUser
 * - App\Domain\Identity\Models\PlatformUser
 */
class User extends \App\Domain\Identity\Models\StaffUser
{
    //
}
