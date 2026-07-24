<?php

namespace App\Domain\Fleet\Models;

use App\Domain\Crm\Models\Customer;
use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class FleetAccount extends Model
{
    use BelongsToTenant;
    use HasUuid;
    use SoftDeletes;

    protected $fillable = [
        'uuid',
        'tenant_id',
        'customer_id',
        'account_code',
        'primary_contact_name',
        'primary_contact_phone',
        'primary_contact_email',
        'billing_email',
        'status',
        'billing_cycle',
        'payment_terms_days',
        'credit_limit',
        'account_opened_on',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'payment_terms_days' => 'integer',
            'credit_limit' => 'decimal:2',
            'account_opened_on' => 'date',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function contracts(): HasMany
    {
        return $this->hasMany(FleetContract::class, 'fleet_account_id');
    }
}
