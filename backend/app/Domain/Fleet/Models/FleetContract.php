<?php

namespace App\Domain\Fleet\Models;

use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class FleetContract extends Model
{
    use BelongsToTenant;
    use HasUuid;
    use SoftDeletes;

    protected $fillable = [
        'uuid',
        'tenant_id',
        'fleet_account_id',
        'contract_number',
        'title',
        'status',
        'start_date',
        'end_date',
        'signed_on',
        'contract_value',
        'billing_cycle',
        'payment_terms_days',
        'vehicle_limit',
        'auto_renew',
        'coverage_summary',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'start_date' => 'date',
            'end_date' => 'date',
            'signed_on' => 'date',
            'contract_value' => 'decimal:2',
            'payment_terms_days' => 'integer',
            'vehicle_limit' => 'integer',
            'auto_renew' => 'boolean',
        ];
    }

    public function fleetAccount(): BelongsTo
    {
        return $this->belongsTo(FleetAccount::class, 'fleet_account_id');
    }
}
