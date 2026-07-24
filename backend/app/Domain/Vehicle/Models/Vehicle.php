<?php

namespace App\Domain\Vehicle\Models;

use App\Domain\Crm\Models\Customer;
use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class Vehicle extends Model
{
    use BelongsToTenant;
    use HasUuid;
    use SoftDeletes;

    protected $fillable = [
        'uuid', 'tenant_id', 'customer_id', 'plate_no', 'plate_no_normalized', 'vin',
        'make', 'model', 'year', 'color', 'fuel_type', 'odometer_unit', 'last_odometer', 'notes',
        'fleet_unit_code', 'fleet_status', 'assigned_driver',
    ];

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public static function normalizePlate(string $plate): string
    {
        return strtoupper(preg_replace('/\s+/', '', $plate) ?? $plate);
    }
}
