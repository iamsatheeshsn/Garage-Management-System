<?php

namespace App\Http\Controllers\Api\V1\Staff\Catalog;

use App\Domain\Catalog\Models\ServiceCategory;
use App\Domain\Catalog\Models\ServiceItem;
use App\Domain\Catalog\Models\TaxRate;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ServiceController extends Controller
{
    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $categoryUuid = is_string($request->query('category_uuid')) ? trim($request->query('category_uuid')) : '';

        $q = ServiceItem::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with([
                'category' => fn ($rel) => $rel->withoutGlobalScopes(),
                'taxRate' => fn ($rel) => $rel->withoutGlobalScopes(),
            ])
            ->orderBy('name');

        if ($status === 'active') {
            $q->where('is_active', true);
        } elseif ($status === 'inactive') {
            $q->where('is_active', false);
        }

        if ($categoryUuid !== '') {
            $catId = ServiceCategory::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)->where('uuid', $categoryUuid)->value('id');
            if ($catId) {
                $q->where('service_category_id', $catId);
            } else {
                $q->whereRaw('1 = 0');
            }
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
        $base = ServiceItem::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);

        return ApiResponse::success(
            $items->getCollection()->map(fn (ServiceItem $s) => $this->transform($s))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => [
                    'total' => (clone $base)->count(),
                    'active' => (clone $base)->where('is_active', true)->count(),
                    'inactive' => (clone $base)->where('is_active', false)->count(),
                    'categories' => ServiceCategory::query()->withoutGlobalScopes()
                        ->where('tenant_id', $tenantId)->where('is_active', true)->count(),
                ],
                'filters' => [
                    'status' => $status !== '' ? $status : null,
                    'category_uuid' => $categoryUuid !== '' ? $categoryUuid : null,
                    'q' => $search !== '' ? $search : null,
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
                Rule::unique('services', 'code')->where(fn ($q) => $q->where('tenant_id', $tenantId)->whereNull('deleted_at')),
            ],
            'name' => ['required', 'string', 'max:200'],
            'description' => ['nullable', 'string'],
            'duration_minutes' => ['nullable', 'integer', 'min:1'],
            'default_price' => ['required', 'numeric', 'min:0'],
            'tax_rate_uuid' => ['nullable', 'uuid'],
            'category_uuid' => ['nullable', 'uuid'],
            'is_active' => ['boolean'],
        ]);

        $row = ServiceItem::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'code' => strtoupper(trim($data['code'])),
            'name' => $data['name'],
            'description' => $data['description'] ?? null,
            'duration_minutes' => $data['duration_minutes'] ?? null,
            'default_price' => $data['default_price'],
            'tax_rate_id' => $this->resolveTaxId($data['tax_rate_uuid'] ?? null, $tenantId),
            'service_category_id' => $this->resolveCategoryId($data['category_uuid'] ?? null, $tenantId),
            'is_active' => $data['is_active'] ?? true,
        ]);

        return ApiResponse::success($this->transform($this->loadRelations($row)), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $row = ServiceItem::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->first();

        if (! $row) {
            return ApiResponse::error('Service not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:200'],
            'description' => ['nullable', 'string'],
            'duration_minutes' => ['nullable', 'integer', 'min:1'],
            'default_price' => ['sometimes', 'numeric', 'min:0'],
            'tax_rate_uuid' => ['nullable', 'uuid'],
            'category_uuid' => ['nullable', 'uuid'],
            'is_active' => ['boolean'],
        ]);

        if (array_key_exists('tax_rate_uuid', $data)) {
            $row->tax_rate_id = $this->resolveTaxId($data['tax_rate_uuid'], $tenantId);
            unset($data['tax_rate_uuid']);
        }

        if (array_key_exists('category_uuid', $data)) {
            $row->service_category_id = $this->resolveCategoryId($data['category_uuid'], $tenantId);
            unset($data['category_uuid']);
        }

        $row->fill($data)->save();

        return ApiResponse::success($this->transform($this->loadRelations($row->fresh())));
    }

    protected function resolveTaxId(?string $uuid, int $tenantId): ?int
    {
        if (! $uuid) {
            return null;
        }

        return TaxRate::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $uuid)->value('id');
    }

    protected function resolveCategoryId(?string $uuid, int $tenantId): ?int
    {
        if (! $uuid) {
            return null;
        }

        return ServiceCategory::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $uuid)->value('id');
    }

    protected function loadRelations(ServiceItem $row): ServiceItem
    {
        return $row->load([
            'category' => fn ($rel) => $rel->withoutGlobalScopes(),
            'taxRate' => fn ($rel) => $rel->withoutGlobalScopes(),
        ]);
    }

    protected function transform(ServiceItem $s): array
    {
        return [
            'uuid' => $s->uuid,
            'code' => $s->code,
            'name' => $s->name,
            'description' => $s->description,
            'duration_minutes' => $s->duration_minutes,
            'default_price' => $s->default_price,
            'is_active' => $s->is_active,
            'category' => $s->relationLoaded('category') && $s->category ? [
                'uuid' => $s->category->uuid,
                'code' => $s->category->code,
                'name' => $s->category->name,
            ] : null,
            'tax_rate' => $s->relationLoaded('taxRate') && $s->taxRate ? [
                'uuid' => $s->taxRate->uuid,
                'code' => $s->taxRate->code,
                'name' => $s->taxRate->name,
                'rate_percent' => $s->taxRate->rate_percent,
            ] : null,
        ];
    }
}
