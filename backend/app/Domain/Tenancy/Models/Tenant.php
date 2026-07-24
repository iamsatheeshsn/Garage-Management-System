<?php

namespace App\Domain\Tenancy\Models;

use App\Domain\Organization\Models\Branch;
use App\Domain\Shared\Models\Concerns\HasUuid;
use App\Domain\Tenancy\Enums\TenantStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Tenant extends Model
{
    use HasUuid;
    use SoftDeletes;

    protected $fillable = [
        'uuid',
        'slug',
        'legal_name',
        'trade_name',
        'status',
        'plan_id',
        'timezone',
        'currency_code',
        'locale',
        'tax_id',
        'logo_file_id',
        'trial_ends_at',
        'suspended_at',
    ];

    protected function casts(): array
    {
        return [
            'status' => TenantStatus::class,
            'trial_ends_at' => 'datetime',
            'suspended_at' => 'datetime',
        ];
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class);
    }

    public function branches(): HasMany
    {
        return $this->hasMany(Branch::class);
    }

    public function settings(): HasMany
    {
        return $this->hasMany(TenantSetting::class);
    }

    public function isAccessible(): bool
    {
        return $this->status->allowsAccess();
    }
}
