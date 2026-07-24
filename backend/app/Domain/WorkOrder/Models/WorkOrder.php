<?php

namespace App\Domain\WorkOrder\Models;

use App\Domain\Crm\Models\Customer;
use App\Domain\Shared\Models\Concerns\BelongsToBranch;
use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use App\Domain\Shared\Models\Concerns\HasUuid;
use App\Domain\Vehicle\Models\Vehicle;
use App\Domain\WorkOrder\Enums\WorkOrderStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class WorkOrder extends Model
{
    use BelongsToBranch;
    use BelongsToTenant;
    use HasUuid;
    use SoftDeletes;

    protected $fillable = [
        'uuid', 'tenant_id', 'branch_id', 'wo_number', 'appointment_id', 'customer_id',
        'vehicle_id', 'status', 'priority', 'advisor_staff_user_id', 'complaint',
        'advisor_notes', 'customer_notes', 'inspection_notes', 'inspection_completed_at',
        'service_started_at', 'odometer_in', 'promised_at', 'checked_in_at',
        'ready_at', 'delivered_at', 'closed_at', 'qc_passed_at', 'qc_by_staff_user_id',
        'qa_notes', 'payment_status',
    ];

    protected function casts(): array
    {
        return [
            'status' => WorkOrderStatus::class,
            'promised_at' => 'datetime',
            'checked_in_at' => 'datetime',
            'ready_at' => 'datetime',
            'delivered_at' => 'datetime',
            'closed_at' => 'datetime',
            'qc_passed_at' => 'datetime',
            'inspection_completed_at' => 'datetime',
            'service_started_at' => 'datetime',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }

    public function lines(): HasMany
    {
        return $this->hasMany(WorkOrderLine::class);
    }

    public function statusHistory(): HasMany
    {
        return $this->hasMany(WorkOrderStatusHistory::class);
    }

    public function inspections(): HasMany
    {
        return $this->hasMany(WorkOrderInspection::class);
    }
}
