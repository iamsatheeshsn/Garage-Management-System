<?php

namespace App\Http\Controllers\Api\V1\Staff\Inventory;

use App\Domain\Identity\Models\StaffUser;
use App\Domain\Inventory\Models\Part;
use App\Domain\Inventory\Models\StockBalance;
use App\Domain\Inventory\Models\StockMovement;
use App\Domain\Inventory\Services\StockService;
use App\Domain\Organization\Services\BranchContext;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Domain\WorkOrder\Models\WorkOrder;
use App\Http\Controllers\Api\V1\Staff\Concerns\ResolvesStaffBranch;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StockController extends Controller
{
    use ResolvesStaffBranch;

    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $branchId = app(BranchContext::class)->id();
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $category = is_string($request->query('category')) ? trim($request->query('category')) : '';
        $stock = is_string($request->query('stock')) ? trim($request->query('stock')) : '';

        $q = StockBalance::query()
            ->where('stock_balances.tenant_id', $tenantId)
            ->join('parts', 'parts.id', '=', 'stock_balances.part_id')
            ->select('stock_balances.*')
            ->with('part')
            ->orderBy('parts.name');

        if ($branchId) {
            $q->where('stock_balances.branch_id', $branchId);
        }

        if ($category !== '') {
            $q->whereRaw('LOWER(parts.category) = ?', [mb_strtolower($category)]);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $q->where(function ($query) use ($term) {
                $query->where('parts.sku', 'like', $term)
                    ->orWhere('parts.name', 'like', $term)
                    ->orWhere('parts.brand', 'like', $term);
            });
        }

        if ($stock === 'low') {
            $q->whereNotNull('parts.min_stock')
                ->whereColumn('stock_balances.qty_on_hand', '<=', 'parts.min_stock');
        } elseif ($stock === 'zero') {
            $q->where('stock_balances.qty_on_hand', '<=', 0);
        } elseif ($stock === 'positive') {
            $q->where('stock_balances.qty_on_hand', '>', 0);
        }

        $items = $q->paginate(min((int) $request->query('per_page', 10), 100));

        $base = StockBalance::query()
            ->where('stock_balances.tenant_id', $tenantId)
            ->join('parts', 'parts.id', '=', 'stock_balances.part_id');
        if ($branchId) {
            $base->where('stock_balances.branch_id', $branchId);
        }

        $summaryRow = (clone $base)->selectRaw(
            'COUNT(*) as sku_count,
             COALESCE(SUM(stock_balances.qty_on_hand), 0) as total_qty,
             COALESCE(SUM(stock_balances.qty_on_hand * stock_balances.avg_unit_cost), 0) as total_value,
             SUM(CASE WHEN stock_balances.qty_on_hand <= 0 THEN 1 ELSE 0 END) as zero_count,
             SUM(CASE WHEN parts.min_stock IS NOT NULL AND stock_balances.qty_on_hand <= parts.min_stock THEN 1 ELSE 0 END) as low_count'
        )->first();

        $categories = Part::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->whereNotNull('category')
            ->where('category', '!=', '')
            ->distinct()
            ->orderBy('category')
            ->pluck('category')
            ->values();

        $movementsToday = 0;
        if ($branchId) {
            $movementsToday = StockMovement::query()
                ->where('tenant_id', $tenantId)
                ->where('branch_id', $branchId)
                ->whereDate('occurred_at', now()->toDateString())
                ->count();
        }

        return ApiResponse::success(
            $items->getCollection()->map(fn (StockBalance $b) => $this->transformBalance($b))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => [
                    'total' => (int) ($summaryRow->sku_count ?? 0),
                    'total_qty' => round((float) ($summaryRow->total_qty ?? 0), 3),
                    'total_value' => round((float) ($summaryRow->total_value ?? 0), 2),
                    'zero_stock' => (int) ($summaryRow->zero_count ?? 0),
                    'low_stock' => (int) ($summaryRow->low_count ?? 0),
                    'movements_today' => $movementsToday,
                ],
                'filters' => [
                    'q' => $search !== '' ? $search : null,
                    'category' => $category !== '' ? $category : null,
                    'stock' => $stock !== '' ? $stock : null,
                    'categories' => $categories,
                ],
            ]
        );
    }

    public function movements(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $branchId = app(BranchContext::class)->id();
        $type = is_string($request->query('type')) ? trim($request->query('type')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';

        $q = StockMovement::query()
            ->where('stock_movements.tenant_id', $tenantId)
            ->join('parts', 'parts.id', '=', 'stock_movements.part_id')
            ->select([
                'stock_movements.uuid',
                'stock_movements.movement_type',
                'stock_movements.qty',
                'stock_movements.unit_cost',
                'stock_movements.balance_after',
                'stock_movements.occurred_at',
                'stock_movements.reason_code',
                'stock_movements.note',
                'parts.uuid as part_uuid',
                'parts.sku',
                'parts.name as part_name',
                'parts.uom',
            ])
            ->orderByDesc('stock_movements.occurred_at')
            ->orderByDesc('stock_movements.id');

        if ($branchId) {
            $q->where('stock_movements.branch_id', $branchId);
        }

        if ($type === 'adjust') {
            $q->whereIn('stock_movements.movement_type', ['adjust_in', 'adjust_out']);
        } elseif ($type !== '') {
            $q->where('stock_movements.movement_type', $type);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $q->where(function ($query) use ($term) {
                $query->where('parts.sku', 'like', $term)
                    ->orWhere('parts.name', 'like', $term)
                    ->orWhere('stock_movements.reason_code', 'like', $term);
            });
        }

        $items = $q->paginate(min((int) $request->query('per_page', 10), 100));

        $base = StockMovement::query()->where('tenant_id', $tenantId);
        if ($branchId) {
            $base->where('branch_id', $branchId);
        }

        $summary = [
            'total' => (clone $base)->count(),
            'today' => (clone $base)->whereDate('occurred_at', now()->toDateString())->count(),
            'receipts' => (clone $base)->where('movement_type', 'grn')->count(),
            'issues' => (clone $base)->where('movement_type', 'issue')->count(),
            'adjustments' => (clone $base)->whereIn('movement_type', ['adjust_in', 'adjust_out'])->count(),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn ($row) => [
                'uuid' => $row->uuid,
                'movement_type' => $row->movement_type,
                'qty' => $row->qty,
                'unit_cost' => $row->unit_cost,
                'balance_after' => $row->balance_after,
                'occurred_at' => optional($row->occurred_at)?->toIso8601String(),
                'reason_code' => $row->reason_code,
                'note' => $row->note,
                'part_uuid' => $row->part_uuid,
                'sku' => $row->sku,
                'name' => $row->part_name,
                'uom' => $row->uom,
            ])->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'type' => $type !== '' ? $type : null,
                    'q' => $search !== '' ? $search : null,
                ],
            ]
        );
    }

    public function receive(Request $request, TenantContext $ctx): JsonResponse
    {
        /** @var StaffUser $user */
        $user = $request->user();
        $branchId = $this->requireBranchId($user);
        if ($branchId instanceof JsonResponse) {
            return $branchId;
        }

        $data = $request->validate([
            'part_uuid' => ['required', 'uuid'],
            'qty' => ['required', 'numeric', 'min:0.001'],
            'unit_cost' => ['required', 'numeric', 'min:0'],
        ]);

        $part = Part::query()->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())->where('uuid', $data['part_uuid'])->first();
        if (! $part) {
            return ApiResponse::error('Part not found.', 'NOT_FOUND', 404);
        }

        $result = app(StockService::class)->receive(
            (int) $ctx->id(),
            $branchId,
            $part,
            (float) $data['qty'],
            (float) $data['unit_cost'],
            $user->id
        );
        if ($result instanceof JsonResponse) {
            return $result;
        }

        return ApiResponse::success($this->transformBalance($result->load('part')), status: 201);
    }

    public function adjust(Request $request, TenantContext $ctx): JsonResponse
    {
        /** @var StaffUser $user */
        $user = $request->user();
        $branchId = $this->requireBranchId($user);
        if ($branchId instanceof JsonResponse) {
            return $branchId;
        }

        $data = $request->validate([
            'part_uuid' => ['required', 'uuid'],
            'qty' => ['required', 'numeric'],
            'reason' => ['required', 'string', 'max:50'],
        ]);

        $part = Part::query()->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())->where('uuid', $data['part_uuid'])->first();
        if (! $part) {
            return ApiResponse::error('Part not found.', 'NOT_FOUND', 404);
        }

        $result = app(StockService::class)->adjust(
            (int) $ctx->id(),
            $branchId,
            $part,
            (float) $data['qty'],
            $data['reason'],
            $user->id
        );
        if ($result instanceof JsonResponse) {
            return $result;
        }

        return ApiResponse::success($this->transformBalance($result->load('part')));
    }

    public function issue(Request $request, TenantContext $ctx): JsonResponse
    {
        /** @var StaffUser $user */
        $user = $request->user();
        $branchId = $this->requireBranchId($user);
        if ($branchId instanceof JsonResponse) {
            return $branchId;
        }

        $data = $request->validate([
            'part_uuid' => ['required', 'uuid'],
            'qty' => ['required', 'numeric', 'min:0.001'],
            'work_order_uuid' => ['nullable', 'uuid'],
        ]);

        $part = Part::query()->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())->where('uuid', $data['part_uuid'])->first();
        if (! $part) {
            return ApiResponse::error('Part not found.', 'NOT_FOUND', 404);
        }

        $woId = null;
        if (! empty($data['work_order_uuid'])) {
            $woId = WorkOrder::query()->withoutGlobalScopes()
                ->where('tenant_id', $ctx->id())->where('uuid', $data['work_order_uuid'])->value('id');
            if (! $woId) {
                return ApiResponse::error('Work order not found.', 'WO_NOT_FOUND', 404);
            }
        }

        $result = app(StockService::class)->issueToWorkOrder(
            (int) $ctx->id(),
            $branchId,
            $part,
            (float) $data['qty'],
            $woId,
            $user->id
        );
        if ($result instanceof JsonResponse) {
            return $result;
        }

        return ApiResponse::success($this->transformBalance($result->load('part')));
    }

    protected function transformBalance(StockBalance $b): array
    {
        $part = $b->part;
        $qty = (float) $b->qty_on_hand;
        $min = $part && $part->min_stock !== null ? (float) $part->min_stock : null;
        $value = round($qty * (float) $b->avg_unit_cost, 2);

        return [
            'part_uuid' => $part?->uuid,
            'sku' => $part?->sku,
            'name' => $part?->name,
            'brand' => $part?->brand,
            'category' => $part?->category,
            'uom' => $part?->uom,
            'min_stock' => $part?->min_stock,
            'qty_on_hand' => $b->qty_on_hand,
            'avg_unit_cost' => $b->avg_unit_cost,
            'stock_value' => $value,
            'is_low_stock' => $min !== null && $qty <= $min,
            'is_zero' => $qty <= 0,
        ];
    }
}
