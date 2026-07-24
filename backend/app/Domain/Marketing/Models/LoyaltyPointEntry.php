<?php

namespace App\Domain\Marketing\Models;

use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LoyaltyPointEntry extends Model
{
    use BelongsToTenant;
    use HasUuid;

    public const TYPES = ['earn', 'redeem', 'adjust', 'bonus'];

    protected $fillable = [
        'uuid',
        'tenant_id',
        'loyalty_member_id',
        'entry_type',
        'points',
        'balance_after',
        'reason',
    ];

    protected function casts(): array
    {
        return [
            'points' => 'integer',
            'balance_after' => 'integer',
        ];
    }

    public function member(): BelongsTo
    {
        return $this->belongsTo(LoyaltyMember::class, 'loyalty_member_id');
    }
}
