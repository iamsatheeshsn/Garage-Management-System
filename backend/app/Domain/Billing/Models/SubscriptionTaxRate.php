<?php

namespace App\Domain\Billing\Models;

use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class SubscriptionTaxRate extends Model
{
    use HasUuid;
    use SoftDeletes;

    public const TYPES = ['gst', 'vat', 'sales', 'other'];

    protected $fillable = [
        'uuid',
        'code',
        'name',
        'description',
        'tax_type',
        'rate_percent',
        'is_inclusive',
        'currency_code',
        'country_code',
        'region',
        'plan_codes',
        'is_default',
        'is_active',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'rate_percent' => 'decimal:4',
            'is_inclusive' => 'boolean',
            'is_default' => 'boolean',
            'is_active' => 'boolean',
            'plan_codes' => 'array',
        ];
    }

    public function effectiveStatus(): string
    {
        return $this->is_active ? 'active' : 'inactive';
    }

    /**
     * @return array{tax: float, net: float, gross: float}
     */
    public function calculate(float $amount): array
    {
        $amount = max(0, round($amount, 2));
        $rate = max(0, (float) $this->rate_percent);

        if ($this->is_inclusive) {
            $gross = $amount;
            $net = $rate > 0 ? round($gross / (1 + ($rate / 100)), 2) : $gross;
            $tax = round($gross - $net, 2);

            return ['tax' => $tax, 'net' => $net, 'gross' => $gross];
        }

        $net = $amount;
        $tax = round($net * ($rate / 100), 2);
        $gross = round($net + $tax, 2);

        return ['tax' => $tax, 'net' => $net, 'gross' => $gross];
    }
}
