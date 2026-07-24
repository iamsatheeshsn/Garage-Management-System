<?php

namespace App\Http\Controllers\Api\V1\Staff\Warranty;

use App\Domain\Catalog\Models\ServiceItem;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Domain\Warranty\Models\WarrantyService;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class WarrantyServiceController extends Controller
{
    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';

        $query = WarrantyService::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with(['catalogService' => fn ($q) => $q->withoutGlobalScopes()])
            ->withCount('claims')
            ->orderBy('name');

        if ($status === 'active') {
            $query->where('is_active', true);
        } elseif ($status === 'inactive') {
            $query->where('is_active', false);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($term) {
                $q->where('code', 'like', $term)
                    ->orWhere('name', 'like', $term)
                    ->orWhere('description', 'like', $term);
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $base = WarrantyService::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        $summary = [
            'total' => (clone $base)->count(),
            'active' => (clone $base)->where('is_active', true)->count(),
            'inactive' => (clone $base)->where('is_active', false)->count(),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (WarrantyService $s) => $this->transform($s))->values(),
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
        $row = $this->find($uuid, (int) $ctx->id());
        if (! $row) {
            return ApiResponse::error('Warranty service not found.', 'NOT_FOUND', 404);
        }

        return ApiResponse::success($this->transform($row));
    }

    public function store(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $data = $request->validate([
            'code' => [
                'required', 'string', 'max:40',
                Rule::unique('warranty_services', 'code')->where(fn ($q) => $q->where('tenant_id', $tenantId)->whereNull('deleted_at')),
            ],
            'name' => ['required', 'string', 'max:200'],
            'description' => ['nullable', 'string', 'max:5000'],
            'coverage_months' => ['nullable', 'integer', 'min:1', 'max:120'],
            'coverage_km' => ['nullable', 'integer', 'min:1', 'max:1000000'],
            'service_uuid' => ['nullable', 'uuid'],
            'is_active' => ['boolean'],
            'notes' => ['nullable', 'string', 'max:5000'],
        ]);

        $row = WarrantyService::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'code' => strtoupper(trim($data['code'])),
            'name' => $data['name'],
            'description' => $data['description'] ?? null,
            'coverage_months' => $data['coverage_months'] ?? null,
            'coverage_km' => $data['coverage_km'] ?? null,
            'service_id' => $this->resolveServiceId($data['service_uuid'] ?? null, $tenantId),
            'is_active' => $data['is_active'] ?? true,
            'notes' => $data['notes'] ?? null,
        ]);

        $row->load(['catalogService' => fn ($q) => $q->withoutGlobalScopes()])->loadCount('claims');

        return ApiResponse::success($this->transform($row), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $row = $this->find($uuid, $tenantId);
        if (! $row) {
            return ApiResponse::error('Warranty service not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:200'],
            'description' => ['nullable', 'string', 'max:5000'],
            'coverage_months' => ['nullable', 'integer', 'min:1', 'max:120'],
            'coverage_km' => ['nullable', 'integer', 'min:1', 'max:1000000'],
            'service_uuid' => ['nullable', 'uuid'],
            'is_active' => ['boolean'],
            'notes' => ['nullable', 'string', 'max:5000'],
        ]);

        if (array_key_exists('service_uuid', $data)) {
            $row->service_id = $this->resolveServiceId($data['service_uuid'], $tenantId);
            unset($data['service_uuid']);
        }

        $row->fill($data)->save();
        $row->load(['catalogService' => fn ($q) => $q->withoutGlobalScopes()])->loadCount('claims');

        return ApiResponse::success($this->transform($row));
    }

    public function destroy(string $uuid, TenantContext $ctx): JsonResponse
    {
        $row = $this->find($uuid, (int) $ctx->id());
        if (! $row) {
            return ApiResponse::error('Warranty service not found.', 'NOT_FOUND', 404);
        }

        if ($row->claims()->exists()) {
            return ApiResponse::error(
                'Cannot delete a warranty service that has claims. Deactivate it instead.',
                'HAS_CLAIMS',
                422
            );
        }

        $row->delete();

        return ApiResponse::success(['deleted' => true]);
    }

    protected function resolveServiceId(?string $uuid, int $tenantId): ?int
    {
        if (! $uuid) {
            return null;
        }

        return ServiceItem::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $uuid)->value('id');
    }

    protected function find(string $uuid, int $tenantId): ?WarrantyService
    {
        return WarrantyService::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->with(['catalogService' => fn ($q) => $q->withoutGlobalScopes()])
            ->withCount('claims')
            ->first();
    }

    protected function transform(WarrantyService $s): array
    {
        return [
            'uuid' => $s->uuid,
            'code' => $s->code,
            'name' => $s->name,
            'description' => $s->description,
            'coverage_months' => $s->coverage_months,
            'coverage_km' => $s->coverage_km,
            'is_active' => $s->is_active,
            'notes' => $s->notes,
            'claims_count' => (int) ($s->claims_count ?? 0),
            'catalog_service' => $s->catalogService ? [
                'uuid' => $s->catalogService->uuid,
                'code' => $s->catalogService->code,
                'name' => $s->catalogService->name,
            ] : null,
        ];
    }
}
