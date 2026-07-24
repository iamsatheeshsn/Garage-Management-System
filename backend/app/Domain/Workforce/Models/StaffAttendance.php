<?php

namespace App\Domain\Workforce\Models;

use App\Domain\Identity\Models\StaffUser;
use App\Domain\Organization\Models\Branch;
use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StaffAttendance extends Model
{
    use BelongsToTenant;
    use HasUuid;

    protected $table = 'staff_attendance';

    protected $fillable = [
        'uuid',
        'tenant_id',
        'branch_id',
        'staff_user_id',
        'attendance_date',
        'check_in_at',
        'check_out_at',
        'status',
        'notes',
        'recorded_by_staff_user_id',
    ];

    protected function casts(): array
    {
        return [
            'attendance_date' => 'date',
            'check_in_at' => 'datetime',
            'check_out_at' => 'datetime',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function staffUser(): BelongsTo
    {
        return $this->belongsTo(StaffUser::class, 'staff_user_id');
    }

    public function recordedBy(): BelongsTo
    {
        return $this->belongsTo(StaffUser::class, 'recorded_by_staff_user_id');
    }
}
