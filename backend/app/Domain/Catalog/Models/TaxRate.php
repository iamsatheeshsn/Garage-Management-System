<?php

namespace App\Domain\Catalog\Models;

use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class TaxRate extends Model
{
    use BelongsToTenant;
    use HasUuid;
    use SoftDeletes;

    protected $fillable = [
        'uuid', 'tenant_id', 'code', 'name', 'rate_percent', 'is_inclusive', 'is_active',
    ];

    protected function casts(): array
    {
        return [
            'rate_percent' => 'decimal:4',
            'is_inclusive' => 'boolean',
            'is_active' => 'boolean',
        ];
    }
}
