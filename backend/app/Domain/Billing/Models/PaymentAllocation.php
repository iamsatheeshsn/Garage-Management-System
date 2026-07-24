<?php

namespace App\Domain\Billing\Models;

use Illuminate\Database\Eloquent\Model;

class PaymentAllocation extends Model
{
    protected $fillable = [
        'tenant_id', 'payment_id', 'invoice_id', 'amount',
    ];
}
