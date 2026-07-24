<?php

namespace App\Domain\Billing\Models;

use App\Domain\Shared\Models\Concerns\HasUuid;
use App\Domain\Tenancy\Models\Tenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class SubscriptionPayment extends Model
{
    use HasUuid;
    use SoftDeletes;

    public const STATUS_COMPLETED = 'completed';

    public const STATUS_PENDING = 'pending';

    public const STATUS_FAILED = 'failed';

    public const STATUS_REFUNDED = 'refunded';

    public const METHODS = [
        'bank_transfer',
        'upi',
        'card',
        'cash',
        'cheque',
        'other',
    ];

    protected $fillable = [
        'uuid',
        'receipt_number',
        'tenant_id',
        'subscription_invoice_id',
        'amount',
        'currency_code',
        'method',
        'reference_no',
        'status',
        'paid_at',
        'received_by',
        'notes',
        'refunded_at',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'paid_at' => 'datetime',
            'refunded_at' => 'datetime',
        ];
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(SubscriptionInvoice::class, 'subscription_invoice_id');
    }
}
