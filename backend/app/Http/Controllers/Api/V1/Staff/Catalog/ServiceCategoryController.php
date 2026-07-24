<?php

namespace App\Http\Controllers\Api\V1\Staff\Catalog;

use App\Domain\Catalog\Models\ServiceCategory;
use App\Domain\Catalog\Models\ServiceItem;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ServiceCategoryController extends Controller
{
    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $this->ensureDefaults($tenantId);

        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';

        $q = ServiceCategory::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->withCount('services')
            ->orderBy('sort_order')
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
                    ->orWhere('description', 'like', $term);
            });
        }

        $items = $q->paginate(min((int) $request->query('per_page', 10), 100));
        $base = ServiceCategory::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);

        return ApiResponse::success(
            $items->getCollection()->map(fn (ServiceCategory $c) => $this->transform($c))->values(),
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
        $tenantId = (int) $ctx->id();
        $data = $request->validate([
            'code' => [
                'required', 'string', 'max:40',
                Rule::unique('service_categories', 'code')->where(fn ($q) => $q->where('tenant_id', $tenantId)->whereNull('deleted_at')),
            ],
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string'],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ]);

        $row = ServiceCategory::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'code' => $data['code'],
            'name' => $data['name'],
            'description' => $data['description'] ?? null,
            'is_active' => $data['is_active'] ?? true,
            'sort_order' => $data['sort_order'] ?? 0,
        ]);

        return ApiResponse::success($this->transform($row->loadCount('services')), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $row = ServiceCategory::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $uuid)->first();
        if (! $row) {
            return ApiResponse::error('Category not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'code' => [
                'sometimes', 'string', 'max:40',
                Rule::unique('service_categories', 'code')
                    ->where(fn ($q) => $q->where('tenant_id', $tenantId)->whereNull('deleted_at'))
                    ->ignore($row->id),
            ],
            'name' => ['sometimes', 'string', 'max:120'],
            'description' => ['nullable', 'string'],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ]);
        $row->fill($data)->save();

        return ApiResponse::success($this->transform($row->fresh()->loadCount('services')));
    }

    public function destroy(string $uuid, TenantContext $ctx): JsonResponse
    {
        $row = ServiceCategory::query()->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())->where('uuid', $uuid)->first();
        if (! $row) {
            return ApiResponse::error('Category not found.', 'NOT_FOUND', 404);
        }

        ServiceItem::query()->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())
            ->where('service_category_id', $row->id)
            ->update(['service_category_id' => null]);

        $row->delete();

        return ApiResponse::success(['uuid' => $uuid, 'deleted' => true]);
    }

    protected function ensureDefaults(int $tenantId): void
    {
        if (ServiceCategory::query()->withoutGlobalScopes()->where('tenant_id', $tenantId)->exists()) {
            return;
        }

        foreach ([
            ['code' => 'GENERAL', 'name' => 'General service', 'sort_order' => 0],
            ['code' => 'LABOR', 'name' => 'Labor', 'sort_order' => 1],
            ['code' => 'MAINT', 'name' => 'Maintenance', 'sort_order' => 2],
            ['code' => 'DIAG', 'name' => 'Diagnostics', 'sort_order' => 3],
        ] as $row) {
            ServiceCategory::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenantId,
                'code' => $row['code'],
                'name' => $row['name'],
                'description' => null,
                'is_active' => true,
                'sort_order' => $row['sort_order'],
            ]);
        }
    }

    protected function transform(ServiceCategory $c): array
    {
        return [
            'uuid' => $c->uuid,
            'code' => $c->code,
            'name' => $c->name,
            'description' => $c->description,
            'is_active' => (bool) $c->is_active,
            'sort_order' => (int) $c->sort_order,
            'service_count' => (int) ($c->services_count ?? 0),
        ];
    }
}
