<?php

namespace App\Domain\Billing\Models;

use App\Domain\Identity\Models\StaffUser;
use App\Domain\Organization\Models\Branch;
use App\Domain\Shared\Models\Concerns\BelongsToBranch;
use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class Expense extends Model
{
    use BelongsToBranch;
    use BelongsToTenant;
    use HasUuid;
    use SoftDeletes;

    protected $fillable = [
        'uuid',
        'tenant_id',
        'branch_id',
        'expense_number',
        'expense_date',
        'category',
        'title',
        'vendor_name',
        'payment_method',
        'status',
        'amount',
        'tax_amount',
        'total',
        'reference_no',
        'notes',
        'recorded_by_staff_user_id',
    ];

    protected function casts(): array
    {
        return [
            'expense_date' => 'date',
            'amount' => 'decimal:2',
            'tax_amount' => 'decimal:2',
            'total' => 'decimal:2',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function recordedBy(): BelongsTo
    {
        return $this->belongsTo(StaffUser::class, 'recorded_by_staff_user_id');
    }
}
