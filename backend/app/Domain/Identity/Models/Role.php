<?php

namespace App\Domain\Identity\Models;

use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Role extends Model
{
    use HasUuid;
    use SoftDeletes;

    public const REALM_TENANT = 'tenant';

    public const REALM_PLATFORM = 'platform';

    protected $fillable = [
        'uuid',
        'realm',
        'tenant_key',
        'tenant_id',
        'code',
        'name',
        'is_system',
    ];

    protected function casts(): array
    {
        return [
            'is_system' => 'boolean',
        ];
    }

    public function permissions(): BelongsToMany
    {
        return $this->belongsToMany(Permission::class, 'role_permission');
    }

    public function staffUsers(): BelongsToMany
    {
        return $this->belongsToMany(StaffUser::class, 'staff_user_role');
    }

    public function isPlatform(): bool
    {
        return $this->realm === self::REALM_PLATFORM;
    }

    public static function tenantKeyFor(?int $tenantId): string
    {
        return $tenantId === null ? 'platform' : 't:'.$tenantId;
    }
}
