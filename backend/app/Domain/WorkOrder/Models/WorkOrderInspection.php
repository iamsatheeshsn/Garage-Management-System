<?php

namespace App\Domain\WorkOrder\Models;

use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WorkOrderInspection extends Model
{
    use BelongsToTenant;
    use HasUuid;

    protected $fillable = [
        'uuid', 'tenant_id', 'work_order_id', 'item_code', 'label',
        'result', 'notes', 'inspected_by',
    ];

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class);
    }
}
