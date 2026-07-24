<?php

namespace App\Domain\Billing\Models;

use Illuminate\Database\Eloquent\Model;

class InvoiceLine extends Model
{
    protected $fillable = [
        'tenant_id', 'invoice_id', 'work_order_line_id', 'line_type', 'description',
        'qty', 'unit_price', 'tax_rate_id', 'tax_amount', 'line_total', 'sort_order',
    ];
}
