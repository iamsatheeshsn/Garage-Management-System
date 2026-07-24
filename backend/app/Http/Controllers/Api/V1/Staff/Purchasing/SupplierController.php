<?php

namespace App\Http\Controllers\Api\V1\Staff\Purchasing;

use App\Domain\Purchasing\Models\PurchaseOrder;
use App\Domain\Purchasing\Models\Supplier;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class SupplierController extends Controller
{
    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';

        $q = Supplier::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->orderBy('name');

        if ($status === 'active') {
            $q->where('is_active', true);
        } elseif ($status === 'inactive') {
            $q->where('is_active', false);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $q->where(function ($query) use ($term) {
                $query->where('name', 'like', $term)
                    ->orWhere('code', 'like', $term)
                    ->orWhere('phone', 'like', $term)
                    ->orWhere('email', 'like', $term)
                    ->orWhere('gstin', 'like', $term);
            });
        }

        $items = $q->paginate(min((int) $request->query('per_page', 10), 100));

        $base = Supplier::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        $summary = [
            'total' => (clone $base)->count(),
            'active' => (clone $base)->where('is_active', true)->count(),
            'inactive' => (clone $base)->where('is_active', false)->count(),
            'with_gstin' => (clone $base)->whereNotNull('gstin')->where('gstin', '!=', '')->count(),
            'with_email' => (clone $base)->whereNotNull('email')->where('email', '!=', '')->count(),
        ];

        $poCounts = PurchaseOrder::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->whereNotNull('supplier_id')
            ->selectRaw('supplier_id, COUNT(*) as po_count')
            ->groupBy('supplier_id')
            ->pluck('po_count', 'supplier_id');

        return ApiResponse::success(
            $items->getCollection()->map(function (Supplier $s) use ($poCounts) {
                return $this->transform($s, (int) ($poCounts[$s->id] ?? 0));
            })->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'status' => $status !== '' ? $status : null,
                    'q' => $search !== '' ? $search : null,
                ],
            ]
        );
    }

    public function show(string $uuid, TenantContext $ctx): JsonResponse
    {
        $supplier = $this->find($uuid, (int) $ctx->id());
        if (! $supplier) {
            return ApiResponse::error('Supplier not found.', 'NOT_FOUND', 404);
        }

        $poCount = PurchaseOrder::query()->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())
            ->where('supplier_id', $supplier->id)
            ->count();

        return ApiResponse::success($this->transform($supplier, $poCount));
    }

    public function store(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $data = $this->validated($request, $tenantId);

        $supplier = Supplier::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'code' => $data['code'] ?? null,
            'name' => $data['name'],
            'phone' => $data['phone'] ?? null,
            'email' => $data['email'] ?? null,
            'gstin' => $data['gstin'] ?? null,
            'address' => $data['address'] ?? null,
            'is_active' => $data['is_active'] ?? true,
        ]);

        return ApiResponse::success($this->transform($supplier, 0), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $supplier = $this->find($uuid, $tenantId);
        if (! $supplier) {
            return ApiResponse::error('Supplier not found.', 'NOT_FOUND', 404);
        }

        $data = $this->validated($request, $tenantId, $supplier->id);
        $supplier->fill([
            'code' => array_key_exists('code', $data) ? ($data['code'] ?: null) : $supplier->code,
            'name' => $data['name'] ?? $supplier->name,
            'phone' => array_key_exists('phone', $data) ? ($data['phone'] ?: null) : $supplier->phone,
            'email' => array_key_exists('email', $data) ? ($data['email'] ?: null) : $supplier->email,
            'gstin' => array_key_exists('gstin', $data) ? ($data['gstin'] ?: null) : $supplier->gstin,
            'address' => array_key_exists('address', $data) ? ($data['address'] ?: null) : $supplier->address,
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : $supplier->is_active,
        ])->save();

        $poCount = PurchaseOrder::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('supplier_id', $supplier->id)
            ->count();

        return ApiResponse::success($this->transform($supplier->fresh(), $poCount));
    }

    /**
     * @return array<string, mixed>
     */
    protected function validated(Request $request, int $tenantId, ?int $ignoreId = null): array
    {
        $codeRule = Rule::unique('suppliers', 'code')
            ->where(fn ($q) => $q->where('tenant_id', $tenantId)->whereNull('deleted_at'));
        if ($ignoreId) {
            $codeRule = $codeRule->ignore($ignoreId);
        }

        return $request->validate([
            'name' => [$ignoreId ? 'sometimes' : 'required', 'string', 'max:200'],
            'code' => ['nullable', 'string', 'max:40', $codeRule],
            'phone' => ['nullable', 'string', 'max:30'],
            'email' => ['nullable', 'email', 'max:191'],
            'gstin' => ['nullable', 'string', 'max:20'],
            'address' => ['nullable', 'string', 'max:1000'],
            'is_active' => ['boolean'],
        ]);
    }

    protected function find(string $uuid, int $tenantId): ?Supplier
    {
        return Supplier::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $uuid)->first();
    }

    protected function transform(Supplier $s, int $poCount = 0): array
    {
        return [
            'uuid' => $s->uuid,
            'code' => $s->code,
            'name' => $s->name,
            'phone' => $s->phone,
            'email' => $s->email,
            'gstin' => $s->gstin,
            'address' => $s->address,
            'is_active' => $s->is_active,
            'po_count' => $poCount,
        ];
    }
}
