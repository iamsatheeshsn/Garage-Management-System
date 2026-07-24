<?php

namespace App\Domain\Billing\Models;

use App\Domain\Shared\Models\Concerns\HasUuid;
use App\Domain\Tenancy\Models\Plan;
use App\Domain\Tenancy\Models\Tenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class SubscriptionInvoice extends Model
{
    use HasUuid;
    use SoftDeletes;

    public const STATUS_DRAFT = 'draft';

    public const STATUS_ISSUED = 'issued';

    public const STATUS_PAID = 'paid';

    public const STATUS_OVERDUE = 'overdue';

    public const STATUS_VOID = 'void';

    protected $fillable = [
        'uuid',
        'invoice_number',
        'tenant_id',
        'plan_id',
        'plan_code',
        'plan_name',
        'status',
        'period_start',
        'period_end',
        'invoice_date',
        'due_date',
        'currency_code',
        'subtotal',
        'tax_amount',
        'total',
        'amount_paid',
        'amount_due',
        'line_description',
        'billing_name',
        'billing_email',
        'notes',
        'paid_at',
        'voided_at',
    ];

    protected function casts(): array
    {
        return [
            'period_start' => 'date',
            'period_end' => 'date',
            'invoice_date' => 'date',
            'due_date' => 'date',
            'subtotal' => 'decimal:2',
            'tax_amount' => 'decimal:2',
            'total' => 'decimal:2',
            'amount_paid' => 'decimal:2',
            'amount_due' => 'decimal:2',
            'paid_at' => 'datetime',
            'voided_at' => 'datetime',
        ];
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(SubscriptionPayment::class);
    }

    public function refreshOverdueStatus(): void
    {
        if (! in_array($this->status, [self::STATUS_ISSUED, self::STATUS_OVERDUE], true)) {
            return;
        }

        $shouldBeOverdue = $this->due_date && $this->due_date->isPast() && (float) $this->amount_due > 0;
        $next = $shouldBeOverdue ? self::STATUS_OVERDUE : self::STATUS_ISSUED;
        if ($this->status !== $next) {
            $this->status = $next;
            $this->saveQuietly();
        }
    }
}
