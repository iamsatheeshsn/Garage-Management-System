<?php

namespace App\Domain\Inventory\Models;

use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Part extends Model
{
    use BelongsToTenant;
    use HasUuid;
    use SoftDeletes;

    protected $fillable = [
        'uuid', 'tenant_id', 'sku', 'name', 'brand', 'category', 'uom',
        'tax_rate_id', 'default_sell_price', 'min_stock', 'max_stock', 'is_active',
    ];

    protected function casts(): array
    {
        return [
            'default_sell_price' => 'decimal:2',
            'min_stock' => 'decimal:3',
            'max_stock' => 'decimal:3',
            'is_active' => 'boolean',
        ];
    }
}
