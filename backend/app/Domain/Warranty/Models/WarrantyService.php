<?php

namespace App\Domain\Warranty\Models;

use App\Domain\Catalog\Models\ServiceItem;
use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class WarrantyService extends Model
{
    use BelongsToTenant;
    use HasUuid;
    use SoftDeletes;

    protected $fillable = [
        'uuid',
        'tenant_id',
        'code',
        'name',
        'description',
        'coverage_months',
        'coverage_km',
        'service_id',
        'is_active',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'coverage_months' => 'integer',
            'coverage_km' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function catalogService(): BelongsTo
    {
        return $this->belongsTo(ServiceItem::class, 'service_id');
    }

    public function claims(): HasMany
    {
        return $this->hasMany(WarrantyClaim::class);
    }
}
