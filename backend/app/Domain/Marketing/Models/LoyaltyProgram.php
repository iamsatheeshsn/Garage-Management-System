<?php

namespace App\Domain\Marketing\Models;

use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class LoyaltyProgram extends Model
{
    use BelongsToTenant;
    use HasUuid;
    use SoftDeletes;

    protected $fillable = [
        'uuid',
        'tenant_id',
        'name',
        'is_active',
        'earn_spend_amount',
        'earn_points',
        'point_value',
        'min_redeem_points',
        'welcome_bonus_points',
        'points_expiry_days',
        'terms',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'earn_spend_amount' => 'decimal:2',
            'earn_points' => 'integer',
            'point_value' => 'decimal:4',
            'min_redeem_points' => 'integer',
            'welcome_bonus_points' => 'integer',
            'points_expiry_days' => 'integer',
        ];
    }
}
