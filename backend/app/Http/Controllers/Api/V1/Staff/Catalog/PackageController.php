<?php

namespace App\Http\Controllers\Api\V1\Staff\Catalog;

use App\Domain\Catalog\Models\ServiceItem;
use App\Domain\Catalog\Models\ServicePackage;
use App\Domain\Catalog\Models\ServicePackageItem;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PackageController extends Controller
{
    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';

        $q = ServicePackage::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with(['items.service' => fn ($rel) => $rel->withoutGlobalScopes()])
            ->orderBy('name');

        if ($status === 'active') {
            $q->where('is_active', true);
        } elseif ($status === 'inactive') {
            $q->where('is_active', false);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $q->where(function ($query) use ($term) {
                $query->where('name', 'like', $term)->orWhere('code', 'like', $term);
            });
        }

        $items = $q->paginate(min((int) $request->query('per_page', 10), 100));
        $base = ServicePackage::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);

        return ApiResponse::success(
            $items->getCollection()->map(fn (ServicePackage $p) => [
                'uuid' => $p->uuid,
                'code' => $p->code,
                'name' => $p->name,
                'package_price' => $p->package_price,
                'is_active' => $p->is_active,
                'item_count' => $p->items->count(),
                'items' => $p->items->map(fn ($i) => [
                    'service_uuid' => $i->service?->uuid,
                    'service_name' => $i->service?->name,
                    'service_code' => $i->service?->code,
                    'qty' => $i->qty,
                ])->values(),
            ])->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => [
                    'total' => (clone $base)->count(),
                    'active' => (clone $base)->where('is_active', true)->count(),
                    'inactive' => (clone $base)->where('is_active', false)->count(),
                ],
            ]
        );
    }

    public function store(Request $request, TenantContext $ctx): JsonResponse
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:40'],
            'name' => ['required', 'string', 'max:200'],
            'package_price' => ['nullable', 'numeric', 'min:0'],
            'items' => ['nullable', 'array'],
            'items.*.service_uuid' => ['required_with:items', 'uuid'],
            'items.*.qty' => ['required_with:items', 'numeric', 'min:0.001'],
        ]);

        $pkg = DB::transaction(function () use ($data, $ctx) {
            $pkg = ServicePackage::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $ctx->id(),
                'code' => $data['code'],
                'name' => $data['name'],
                'package_price' => $data['package_price'] ?? null,
                'is_active' => true,
            ]);

            foreach ($data['items'] ?? [] as $item) {
                $serviceId = ServiceItem::query()->withoutGlobalScopes()
                    ->where('tenant_id', $ctx->id())->where('uuid', $item['service_uuid'])->value('id');
                if ($serviceId) {
                    ServicePackageItem::query()->create([
                        'tenant_id' => $ctx->id(),
                        'service_package_id' => $pkg->id,
                        'service_id' => $serviceId,
                        'qty' => $item['qty'],
                    ]);
                }
            }

            return $pkg;
        });

        return ApiResponse::success([
            'uuid' => $pkg->uuid, 'code' => $pkg->code, 'name' => $pkg->name,
            'package_price' => $pkg->package_price, 'is_active' => $pkg->is_active,
        ], status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $pkg = ServicePackage::query()->withoutGlobalScopes()->where('tenant_id', $ctx->id())->where('uuid', $uuid)->first();
        if (! $pkg) {
            return ApiResponse::error('Package not found.', 'NOT_FOUND', 404);
        }
        $pkg->fill($request->validate([
            'name' => ['sometimes', 'string', 'max:200'],
            'package_price' => ['nullable', 'numeric', 'min:0'],
            'is_active' => ['boolean'],
        ]))->save();

        return ApiResponse::success([
            'uuid' => $pkg->uuid, 'code' => $pkg->code, 'name' => $pkg->name,
            'package_price' => $pkg->package_price, 'is_active' => $pkg->is_active,
        ]);
    }
}
