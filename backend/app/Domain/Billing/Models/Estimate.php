<?php

namespace App\Domain\Billing\Models;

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
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Estimate extends Model
{
    use BelongsToBranch;
    use BelongsToTenant;
    use HasUuid;
    use SoftDeletes;

    protected $fillable = [
        'uuid',
        'tenant_id',
        'branch_id',
        'customer_id',
        'vehicle_id',
        'work_order_id',
        'estimate_number',
        'status',
        'estimate_date',
        'valid_until',
        'subtotal',
        'discount_amount',
        'tax_amount',
        'total',
        'notes',
        'customer_notes',
        'sent_at',
        'approved_at',
        'rejected_at',
        'created_by_staff_user_id',
    ];

    protected function casts(): array
    {
        return [
            'estimate_date' => 'date',
            'valid_until' => 'date',
            'sent_at' => 'datetime',
            'approved_at' => 'datetime',
            'rejected_at' => 'datetime',
            'subtotal' => 'decimal:2',
            'discount_amount' => 'decimal:2',
            'tax_amount' => 'decimal:2',
            'total' => 'decimal:2',
        ];
    }

    public function lines(): HasMany
    {
        return $this->hasMany(EstimateLine::class)->orderBy('sort_order');
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class);
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(StaffUser::class, 'created_by_staff_user_id');
    }
}
