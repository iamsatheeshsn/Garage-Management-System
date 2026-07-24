<?php

namespace App\Http\Controllers\Api\V1\Staff\Inventory;

use App\Domain\Catalog\Models\TaxRate;
use App\Domain\Inventory\Models\Part;
use App\Domain\Inventory\Models\StockBalance;
use App\Domain\Organization\Services\BranchContext;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class PartController extends Controller
{
    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $category = is_string($request->query('category')) ? trim($request->query('category')) : '';
        $brand = is_string($request->query('brand')) ? trim($request->query('brand')) : '';

        $q = Part::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->orderBy('name');

        if ($status === 'active') {
            $q->where('is_active', true);
        } elseif ($status === 'inactive') {
            $q->where('is_active', false);
        }

        if ($category !== '') {
            $q->whereRaw('LOWER(category) = ?', [mb_strtolower($category)]);
        }

        if ($brand !== '') {
            $q->where('brand', 'like', '%'.$brand.'%');
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $q->where(function ($query) use ($term) {
                $query->where('sku', 'like', $term)
                    ->orWhere('name', 'like', $term)
                    ->orWhere('brand', 'like', $term)
                    ->orWhere('category', 'like', $term);
            });
        }

        $items = $q->paginate(min((int) $request->query('per_page', 10), 100));

        $branchId = app(BranchContext::class)->id();
        $stockMap = [];
        if ($branchId && $items->count() > 0) {
            $partIds = $items->getCollection()->pluck('id')->all();
            $stockMap = StockBalance::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('branch_id', $branchId)
                ->whereIn('part_id', $partIds)
                ->get()
                ->keyBy('part_id');
        }

        $base = Part::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        $scope = (clone $base);
        if ($category !== '') {
            $scope->whereRaw('LOWER(category) = ?', [mb_strtolower($category)]);
        }

        $categories = Part::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->whereNotNull('category')
            ->where('category', '!=', '')
            ->distinct()
            ->orderBy('category')
            ->pluck('category')
            ->values();

        $brands = (clone $scope)
            ->whereNotNull('brand')
            ->where('brand', '!=', '')
            ->distinct()
            ->count('brand');

        $summary = [
            'total' => (clone $scope)->count(),
            'active' => (clone $scope)->where('is_active', true)->count(),
            'inactive' => (clone $scope)->where('is_active', false)->count(),
            'categories' => $categories->count(),
            'with_min_stock' => (clone $scope)->whereNotNull('min_stock')->count(),
            'brands' => $brands,
            'matched' => $items->total(),
            'scoped' => $category !== '',
        ];

        return ApiResponse::success(
            $items->getCollection()->map(function (Part $p) use ($stockMap) {
                $stock = $stockMap[$p->id] ?? null;

                return $this->transform($p, $stock);
            })->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'status' => $status !== '' ? $status : null,
                    'category' => $category !== '' ? $category : null,
                    'brand' => $brand !== '' ? $brand : null,
                    'q' => $search !== '' ? $search : null,
                    'categories' => $categories,
                ],
            ]
        );
    }

    public function store(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $data = $request->validate([
            'sku' => [
                'required', 'string', 'max:60',
                Rule::unique('parts', 'sku')->where(fn ($q) => $q->where('tenant_id', $tenantId)->whereNull('deleted_at')),
            ],
            'name' => ['required', 'string', 'max:200'],
            'brand' => ['nullable', 'string', 'max:100'],
            'category' => ['nullable', 'string', 'max:100'],
            'uom' => ['nullable', 'string', 'max:20'],
            'default_sell_price' => ['nullable', 'numeric', 'min:0'],
            'min_stock' => ['nullable', 'numeric', 'min:0'],
            'max_stock' => ['nullable', 'numeric', 'min:0'],
            'tax_rate_uuid' => ['nullable', 'uuid'],
            'is_active' => ['boolean'],
        ]);

        $taxId = null;
        if (! empty($data['tax_rate_uuid'])) {
            $taxId = TaxRate::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)->where('uuid', $data['tax_rate_uuid'])->value('id');
        }

        $part = Part::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'sku' => $data['sku'],
            'name' => $data['name'],
            'brand' => $data['brand'] ?? null,
            'category' => $data['category'] ?? null,
            'uom' => $data['uom'] ?? 'pcs',
            'default_sell_price' => $data['default_sell_price'] ?? 0,
            'min_stock' => $data['min_stock'] ?? null,
            'max_stock' => $data['max_stock'] ?? null,
            'tax_rate_id' => $taxId,
            'is_active' => $data['is_active'] ?? true,
        ]);

        return ApiResponse::success($this->transform($part), status: 201);
    }

    public function show(string $uuid, TenantContext $ctx): JsonResponse
    {
        $part = Part::query()->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())->where('uuid', $uuid)->first();
        if (! $part) {
            return ApiResponse::error('Part not found.', 'NOT_FOUND', 404);
        }

        $stock = null;
        if ($branchId = app(BranchContext::class)->id()) {
            $stock = StockBalance::query()->withoutGlobalScopes()
                ->where('tenant_id', $ctx->id())
                ->where('branch_id', $branchId)
                ->where('part_id', $part->id)
                ->first();
        }

        return ApiResponse::success($this->transform($part, $stock));
    }

    public function update(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $part = Part::query()->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())->where('uuid', $uuid)->first();
        if (! $part) {
            return ApiResponse::error('Part not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:200'],
            'brand' => ['nullable', 'string', 'max:100'],
            'category' => ['nullable', 'string', 'max:100'],
            'uom' => ['nullable', 'string', 'max:20'],
            'default_sell_price' => ['sometimes', 'numeric', 'min:0'],
            'min_stock' => ['nullable', 'numeric', 'min:0'],
            'max_stock' => ['nullable', 'numeric', 'min:0'],
            'is_active' => ['boolean'],
        ]);
        $part->fill($data)->save();

        return ApiResponse::success($this->transform($part->fresh()));
    }

    protected function transform(Part $p, ?StockBalance $stock = null): array
    {
        $qty = $stock ? (float) $stock->qty_on_hand : null;
        $min = $p->min_stock !== null ? (float) $p->min_stock : null;

        return [
            'uuid' => $p->uuid,
            'sku' => $p->sku,
            'name' => $p->name,
            'brand' => $p->brand,
            'category' => $p->category,
            'uom' => $p->uom,
            'default_sell_price' => $p->default_sell_price,
            'min_stock' => $p->min_stock,
            'max_stock' => $p->max_stock,
            'is_active' => $p->is_active,
            'qty_on_hand' => $qty,
            'is_low_stock' => $qty !== null && $min !== null && $qty <= $min,
        ];
    }
}
