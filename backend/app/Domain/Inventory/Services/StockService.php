<?php

namespace App\Domain\Inventory\Services;

use App\Domain\Inventory\Models\Part;
use App\Domain\Inventory\Models\StockBalance;
use App\Domain\Inventory\Models\StockMovement;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantSettingsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class StockService
{
    public function receive(int $tenantId, int $branchId, Part $part, float $qty, float $unitCost, ?int $userId = null): StockBalance|JsonResponse
    {
        if ($qty <= 0) {
            return ApiResponse::error('Quantity must be positive.', 'INVALID_QTY', 422);
        }

        return DB::transaction(function () use ($tenantId, $branchId, $part, $qty, $unitCost, $userId) {
            $balance = StockBalance::query()
                ->where('tenant_id', $tenantId)
                ->where('branch_id', $branchId)
                ->where('part_id', $part->id)
                ->lockForUpdate()
                ->first();

            if (! $balance) {
                $balance = StockBalance::query()->create([
                    'tenant_id' => $tenantId,
                    'branch_id' => $branchId,
                    'part_id' => $part->id,
                    'qty_on_hand' => 0,
                    'avg_unit_cost' => 0,
                ]);
                $balance = StockBalance::query()->whereKey($balance->id)->lockForUpdate()->firstOrFail();
            }

            $newQty = (float) $balance->qty_on_hand + $qty;
            $newAvg = $newQty > 0
                ? (((float) $balance->qty_on_hand * (float) $balance->avg_unit_cost) + ($qty * $unitCost)) / $newQty
                : 0;

            $balance->qty_on_hand = $newQty;
            $balance->avg_unit_cost = $newAvg;
            $balance->save();

            $this->writeMovement($tenantId, $branchId, $part->id, 'grn', $qty, $unitCost, $newQty, $userId);

            return $balance->fresh();
        });
    }

    public function adjust(int $tenantId, int $branchId, Part $part, float $signedQty, string $reason, ?int $userId = null): StockBalance|JsonResponse
    {
        return DB::transaction(function () use ($tenantId, $branchId, $part, $signedQty, $reason, $userId) {
            $balance = $this->lockBalance($tenantId, $branchId, $part->id);
            $newQty = (float) $balance->qty_on_hand + $signedQty;

            $tenant = \App\Domain\Tenancy\Models\Tenant::query()->findOrFail($tenantId);
            $allowNegative = (bool) app(TenantSettingsService::class)->get($tenant, 'inventory.allow_negative_stock', false);

            if ($newQty < 0 && ! $allowNegative) {
                return ApiResponse::error('Insufficient stock for adjustment.', 'STOCK_INSUFFICIENT', 422);
            }

            $balance->qty_on_hand = $newQty;
            $balance->save();

            $type = $signedQty >= 0 ? 'adjust_in' : 'adjust_out';
            $this->writeMovement(
                $tenantId,
                $branchId,
                $part->id,
                $type,
                $signedQty,
                (float) $balance->avg_unit_cost,
                $newQty,
                $userId,
                $reason
            );

            return $balance->fresh();
        });
    }

    public function issueToWorkOrder(
        int $tenantId,
        int $branchId,
        Part $part,
        float $qty,
        ?int $workOrderId,
        ?int $userId = null
    ): StockBalance|JsonResponse {
        if ($qty <= 0) {
            return ApiResponse::error('Quantity must be positive.', 'INVALID_QTY', 422);
        }

        return DB::transaction(function () use ($tenantId, $branchId, $part, $qty, $workOrderId, $userId) {
            $balance = $this->lockBalance($tenantId, $branchId, $part->id);
            $tenant = \App\Domain\Tenancy\Models\Tenant::query()->findOrFail($tenantId);
            $allowNegative = (bool) app(TenantSettingsService::class)->get($tenant, 'inventory.allow_negative_stock', false);
            $newQty = (float) $balance->qty_on_hand - $qty;

            if ($newQty < 0 && ! $allowNegative) {
                return ApiResponse::error('Insufficient stock to issue parts.', 'STOCK_INSUFFICIENT', 422);
            }

            $unitCost = (float) $balance->avg_unit_cost;
            $balance->qty_on_hand = $newQty;
            $balance->save();

            $this->writeMovement(
                $tenantId,
                $branchId,
                $part->id,
                'issue',
                -$qty,
                $unitCost,
                $newQty,
                $userId,
                null,
                $workOrderId
            );

            return $balance->fresh();
        });
    }

    protected function lockBalance(int $tenantId, int $branchId, int $partId): StockBalance
    {
        $balance = StockBalance::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('part_id', $partId)
            ->lockForUpdate()
            ->first();

        if (! $balance) {
            $balance = StockBalance::query()->create([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'part_id' => $partId,
                'qty_on_hand' => 0,
                'avg_unit_cost' => 0,
            ]);
            $balance = StockBalance::query()->whereKey($balance->id)->lockForUpdate()->firstOrFail();
        }

        return $balance;
    }

    protected function writeMovement(
        int $tenantId,
        int $branchId,
        int $partId,
        string $type,
        float $qty,
        float $unitCost,
        float $balanceAfter,
        ?int $userId,
        ?string $reason = null,
        ?int $workOrderId = null
    ): void {
        StockMovement::query()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'part_id' => $partId,
            'movement_type' => $type,
            'qty' => $qty,
            'unit_cost' => $unitCost,
            'balance_after' => $balanceAfter,
            'work_order_id' => $workOrderId,
            'reason_code' => $reason,
            'occurred_at' => now(),
            'created_by' => $userId,
            'created_at' => now(),
        ]);
    }
}
