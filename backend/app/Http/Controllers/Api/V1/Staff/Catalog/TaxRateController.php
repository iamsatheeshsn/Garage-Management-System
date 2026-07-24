<?php

namespace App\Http\Controllers\Api\V1\Staff\Catalog;

use App\Domain\Catalog\Models\TaxRate;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class TaxRateController extends Controller
{
    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';

        $query = TaxRate::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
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
                    ->orWhere('name', 'like', $term);
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $base = TaxRate::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        $summary = [
            'total' => (clone $base)->count(),
            'active' => (clone $base)->where('is_active', true)->count(),
            'inactive' => (clone $base)->where('is_active', false)->count(),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (TaxRate $t) => $this->transform($t))->values(),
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

    public function store(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $data = $request->validate([
            'code' => [
                'required', 'string', 'max:30',
                Rule::unique('tax_rates', 'code')->where(fn ($q) => $q->where('tenant_id', $tenantId)->whereNull('deleted_at')),
            ],
            'name' => ['required', 'string', 'max:100'],
            'rate_percent' => ['required', 'numeric', 'min:0', 'max:100'],
            'is_inclusive' => ['boolean'],
            'is_active' => ['boolean'],
        ]);

        $row = TaxRate::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'code' => strtoupper(trim($data['code'])),
            'name' => $data['name'],
            'rate_percent' => $data['rate_percent'],
            'is_inclusive' => $data['is_inclusive'] ?? false,
            'is_active' => $data['is_active'] ?? true,
        ]);

        return ApiResponse::success($this->transform($row), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $row = TaxRate::query()->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())
            ->where('uuid', $uuid)
            ->first();

        if (! $row) {
            return ApiResponse::error('Tax rate not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:100'],
            'rate_percent' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'is_inclusive' => ['boolean'],
            'is_active' => ['boolean'],
        ]);

        $row->fill($data)->save();

        return ApiResponse::success($this->transform($row));
    }

    protected function transform(TaxRate $t): array
    {
        return [
            'uuid' => $t->uuid,
            'code' => $t->code,
            'name' => $t->name,
            'rate_percent' => $t->rate_percent,
            'is_inclusive' => $t->is_inclusive,
            'is_active' => $t->is_active,
        ];
    }
}
