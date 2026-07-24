<?php

namespace App\Domain\Organization\Services;

use App\Domain\Organization\Models\NumberSeries;
use Illuminate\Support\Facades\DB;

class NumberSeriesService
{
    /**
     * @return array<string, string>
     */
    public function defaultPrefixes(): array
    {
        return [
            'work_order' => 'WO-',
            'estimate' => 'EST-',
            'invoice' => 'INV-',
            'expense' => 'EXP-',
            'warranty_claim' => 'WRC-',
            'fleet_account' => 'FLT-',
            'fleet_contract' => 'FLC-',
            'loyalty_member' => 'LOY-',
            'payment_receipt' => 'RCP-',
            'credit_note' => 'CN-',
            'grn' => 'GRN-',
            'purchase_order' => 'PO-',
            'purchase_return' => 'PR-',
            'supplier_payment' => 'SPAY-',
            'stock_transfer' => 'TRF-',
        ];
    }

    public function ensureDefaults(int $tenantId, int $branchId): void
    {
        foreach ($this->defaultPrefixes() as $type => $prefix) {
            NumberSeries::query()->withoutGlobalScopes()->firstOrCreate(
                [
                    'tenant_id' => $tenantId,
                    'branch_id' => $branchId,
                    'series_type' => $type,
                ],
                [
                    'prefix' => $prefix,
                    'next_number' => 1,
                    'padding' => 6,
                ]
            );
        }
    }

    public function allocate(int $tenantId, int $branchId, string $seriesType): string
    {
        return DB::transaction(function () use ($tenantId, $branchId, $seriesType) {
            $series = NumberSeries::query()
                ->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('branch_id', $branchId)
                ->where('series_type', $seriesType)
                ->lockForUpdate()
                ->first();

            if ($series === null) {
                $prefix = $this->defaultPrefixes()[$seriesType] ?? strtoupper($seriesType).'-';
                $series = NumberSeries::query()->withoutGlobalScopes()->create([
                    'tenant_id' => $tenantId,
                    'branch_id' => $branchId,
                    'series_type' => $seriesType,
                    'prefix' => $prefix,
                    'next_number' => 1,
                    'padding' => 6,
                ]);
                $series = NumberSeries::query()
                    ->withoutGlobalScopes()
                    ->whereKey($series->id)
                    ->lockForUpdate()
                    ->firstOrFail();
            }

            $number = $series->next_number;
            $series->next_number = $number + 1;
            $series->save();

            return $series->prefix.str_pad((string) $number, $series->padding, '0', STR_PAD_LEFT);
        });
    }
}
