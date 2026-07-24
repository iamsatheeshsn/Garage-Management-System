<?php

namespace App\Domain\WorkOrder\Models;

use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class InspectionTemplate extends Model
{
    use BelongsToTenant;
    use HasUuid;
    use SoftDeletes;

    protected $fillable = [
        'uuid',
        'tenant_id',
        'name',
        'code',
        'description',
        'items_json',
        'is_active',
        'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'items_json' => 'array',
            'is_active' => 'boolean',
        ];
    }
}
