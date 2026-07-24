<?php

namespace App\Domain\Marketing\Models;

use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class MarketingCoupon extends Model
{
    use BelongsToTenant;
    use HasUuid;
    use SoftDeletes;

    public const TYPE_PERCENT = 'percent';

    public const TYPE_FIXED = 'fixed';

    public const APPLIES = ['all', 'labor', 'parts', 'services'];

    protected $fillable = [
        'uuid',
        'tenant_id',
        'code',
        'name',
        'description',
        'discount_type',
        'discount_value',
        'currency_code',
        'max_redemptions',
        'times_redeemed',
        'min_amount',
        'applies_to',
        'is_active',
        'starts_at',
        'ends_at',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'discount_value' => 'decimal:2',
            'min_amount' => 'decimal:2',
            'max_redemptions' => 'integer',
            'times_redeemed' => 'integer',
            'is_active' => 'boolean',
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
        ];
    }

    public function effectiveStatus(): string
    {
        if (! $this->is_active) {
            return 'inactive';
        }

        if ($this->starts_at && $this->starts_at->isFuture()) {
            return 'scheduled';
        }

        if ($this->ends_at && $this->ends_at->isPast()) {
            return 'expired';
        }

        if ($this->max_redemptions !== null && $this->times_redeemed >= $this->max_redemptions) {
            return 'exhausted';
        }

        return 'active';
    }

    public function isRedeemable(): bool
    {
        return $this->effectiveStatus() === 'active';
    }

    public function calculateDiscount(float $amount): float
    {
        if ($amount <= 0) {
            return 0.0;
        }

        if ($this->min_amount !== null && $amount < (float) $this->min_amount) {
            return 0.0;
        }

        if ($this->discount_type === self::TYPE_PERCENT) {
            $pct = max(0, min(100, (float) $this->discount_value));

            return round($amount * ($pct / 100), 2);
        }

        return round(min($amount, max(0, (float) $this->discount_value)), 2);
    }
}
