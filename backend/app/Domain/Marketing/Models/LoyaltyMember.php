<?php

namespace App\Domain\Marketing\Models;

use App\Domain\Crm\Models\Customer;
use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class LoyaltyMember extends Model
{
    use BelongsToTenant;
    use HasUuid;
    use SoftDeletes;

    public const STATUSES = ['active', 'suspended', 'closed'];

    protected $fillable = [
        'uuid',
        'tenant_id',
        'customer_id',
        'loyalty_tier_id',
        'member_code',
        'status',
        'points_balance',
        'lifetime_earned',
        'lifetime_redeemed',
        'enrolled_on',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'points_balance' => 'integer',
            'lifetime_earned' => 'integer',
            'lifetime_redeemed' => 'integer',
            'enrolled_on' => 'date',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function tier(): BelongsTo
    {
        return $this->belongsTo(LoyaltyTier::class, 'loyalty_tier_id');
    }

    public function entries(): HasMany
    {
        return $this->hasMany(LoyaltyPointEntry::class, 'loyalty_member_id');
    }
}
