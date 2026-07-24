<?php

namespace App\Domain\Marketing\Models;

use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class MarketingPromotion extends Model
{
    use BelongsToTenant;
    use HasUuid;
    use SoftDeletes;

    public const TYPES = ['seasonal', 'service_package', 'referral', 'loyalty_boost', 'flash_sale', 'custom'];

    public const DISCOUNT_TYPES = ['none', 'percent', 'fixed'];

    public const CHANNELS = ['all', 'walk_in', 'online', 'sms', 'email'];

    protected $fillable = [
        'uuid',
        'tenant_id',
        'code',
        'title',
        'headline',
        'description',
        'promo_type',
        'discount_type',
        'discount_value',
        'channel',
        'priority',
        'badge_label',
        'is_active',
        'featured',
        'starts_at',
        'ends_at',
        'terms',
        'notes',
        'impressions',
        'conversions',
    ];

    protected function casts(): array
    {
        return [
            'discount_value' => 'decimal:2',
            'priority' => 'integer',
            'is_active' => 'boolean',
            'featured' => 'boolean',
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
            'impressions' => 'integer',
            'conversions' => 'integer',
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

        return 'active';
    }
}
