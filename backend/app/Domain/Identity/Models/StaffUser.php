<?php

namespace App\Domain\Identity\Models;

use App\Domain\Identity\Enums\StaffUserStatus;
use App\Domain\Organization\Models\Branch;
use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use App\Domain\Shared\Models\Concerns\HasUuid;
use App\Domain\Tenancy\Models\Tenant;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class StaffUser extends Authenticatable
{
    use BelongsToTenant;
    use HasApiTokens;
    use HasUuid;
    use Notifiable;
    use SoftDeletes;

    protected $table = 'staff_users';

    protected $fillable = [
        'uuid',
        'tenant_id',
        'name',
        'email',
        'phone',
        'password',
        'status',
        'default_branch_id',
        'last_login_at',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'status' => StaffUserStatus::class,
            'last_login_at' => 'datetime',
        ];
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    public function defaultBranch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'default_branch_id');
    }

    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class, 'staff_user_role');
    }

    public function branches(): BelongsToMany
    {
        return $this->belongsToMany(Branch::class, 'branch_staff_user')
            ->withPivot('is_primary');
    }

    public function isActive(): bool
    {
        return $this->status === StaffUserStatus::Active;
    }
}
