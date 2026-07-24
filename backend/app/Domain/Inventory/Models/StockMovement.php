<?php

namespace App\Domain\Inventory\Models;

use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;

class StockMovement extends Model
{
    use HasUuid;

    public $timestamps = false;

    protected $fillable = [
        'uuid', 'tenant_id', 'branch_id', 'part_id', 'movement_type', 'qty',
        'unit_cost', 'balance_after', 'work_order_id', 'work_order_line_id',
        'reason_code', 'note', 'occurred_at', 'created_by', 'created_at',
    ];

    protected function casts(): array
    {
        return [
            'qty' => 'decimal:3',
            'unit_cost' => 'decimal:4',
            'balance_after' => 'decimal:3',
            'occurred_at' => 'datetime',
            'created_at' => 'datetime',
        ];
    }
}
