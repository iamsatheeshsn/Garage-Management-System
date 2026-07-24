<?php

namespace App\Domain\WorkOrder\Models;

use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WorkOrderLine extends Model
{
    use HasUuid;

    protected $fillable = [
        'uuid', 'tenant_id', 'work_order_id', 'line_type', 'service_id', 'part_id',
        'description', 'qty', 'unit_price', 'unit_cost', 'tax_rate_id', 'tax_amount',
        'line_total', 'is_billable', 'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'qty' => 'decimal:3',
            'unit_price' => 'decimal:2',
            'unit_cost' => 'decimal:4',
            'tax_amount' => 'decimal:2',
            'line_total' => 'decimal:2',
            'is_billable' => 'boolean',
        ];
    }

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class);
    }
}
