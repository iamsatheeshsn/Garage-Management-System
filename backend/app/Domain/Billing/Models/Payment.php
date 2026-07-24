<?php

namespace App\Domain\Billing\Models;

use App\Domain\Shared\Models\Concerns\BelongsToBranch;
use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Payment extends Model
{
    use BelongsToBranch;
    use BelongsToTenant;
    use HasUuid;

    protected $fillable = [
        'uuid', 'tenant_id', 'branch_id', 'customer_id', 'receipt_number', 'method',
        'status', 'amount', 'paid_at', 'reference_no', 'notes', 'idempotency_key',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'paid_at' => 'datetime',
        ];
    }

    public function allocations(): HasMany
    {
        return $this->hasMany(PaymentAllocation::class);
    }
}
