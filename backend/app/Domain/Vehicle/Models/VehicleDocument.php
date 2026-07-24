<?php

namespace App\Domain\Vehicle\Models;

use App\Domain\Identity\Models\StaffUser;
use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Carbon;

class VehicleDocument extends Model
{
    use BelongsToTenant;
    use HasUuid;
    use SoftDeletes;

    public const TYPES = ['rc', 'insurance', 'puc', 'warranty', 'photo', 'other'];

    protected $fillable = [
        'uuid',
        'tenant_id',
        'vehicle_id',
        'doc_type',
        'title',
        'document_number',
        'issued_on',
        'expires_on',
        'notes',
        'disk',
        'path',
        'original_name',
        'mime_type',
        'size_bytes',
        'uploaded_by_staff_user_id',
    ];

    protected function casts(): array
    {
        return [
            'issued_on' => 'date',
            'expires_on' => 'date',
            'size_bytes' => 'integer',
        ];
    }

    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }

    public function uploadedBy(): BelongsTo
    {
        return $this->belongsTo(StaffUser::class, 'uploaded_by_staff_user_id');
    }

    public function expiryStatus(?Carbon $asOf = null): string
    {
        if (! $this->expires_on) {
            return 'none';
        }

        $asOf ??= now()->startOfDay();
        $expires = $this->expires_on->copy()->startOfDay();

        if ($expires->lt($asOf)) {
            return 'expired';
        }

        if ($expires->lte($asOf->copy()->addDays(30))) {
            return 'expiring';
        }

        return 'valid';
    }
}
