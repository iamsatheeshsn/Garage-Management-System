<?php

namespace App\Domain\WorkOrder\Models;

use Illuminate\Database\Eloquent\Model;

class WorkOrderStatusHistory extends Model
{
    public $timestamps = false;

    protected $table = 'work_order_status_history';

    protected $fillable = [
        'tenant_id', 'work_order_id', 'from_status', 'to_status',
        'changed_by_type', 'changed_by_id', 'note', 'created_at',
    ];

    protected function casts(): array
    {
        return ['created_at' => 'datetime'];
    }
}
