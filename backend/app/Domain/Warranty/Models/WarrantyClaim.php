<?php

namespace App\Domain\Warranty\Models;

use App\Domain\Crm\Models\Customer;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Organization\Models\Branch;
use App\Domain\Shared\Models\Concerns\BelongsToBranch;
use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use App\Domain\Shared\Models\Concerns\HasUuid;
use App\Domain\Vehicle\Models\Vehicle;
use App\Domain\WorkOrder\Models\WorkOrder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class WarrantyClaim extends Model
{
    use BelongsToBranch;
    use BelongsToTenant;
    use HasUuid;
    use SoftDeletes;

    protected $fillable = [
        'uuid',
        'tenant_id',
        'branch_id',
        'claim_number',
        'customer_id',
        'vehicle_id',
        'warranty_service_id',
        'work_order_id',
        'claim_date',
        'status',
        'priority',
        'title',
        'issue_summary',
        'diagnosis',
        'resolution_notes',
        'claimed_amount',
        'approved_amount',
        'reference_no',
        'reported_by_staff_user_id',
        'submitted_at',
        'resolved_at',
    ];

    protected function casts(): array
    {
        return [
            'claim_date' => 'date',
            'claimed_amount' => 'decimal:2',
            'approved_amount' => 'decimal:2',
            'submitted_at' => 'datetime',
            'resolved_at' => 'datetime',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }

    public function warrantyService(): BelongsTo
    {
        return $this->belongsTo(WarrantyService::class);
    }

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class);
    }

    public function reportedBy(): BelongsTo
    {
        return $this->belongsTo(StaffUser::class, 'reported_by_staff_user_id');
    }
}
