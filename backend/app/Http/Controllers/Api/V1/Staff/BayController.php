<?php

namespace App\Http\Controllers\Api\V1\Staff;

use App\Domain\Organization\Models\Bay;
use App\Domain\Organization\Models\Branch;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class BayController extends Controller
{
    public function index(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = $tenantContext->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $branchUuid = is_string($request->query('branch_uuid')) ? trim($request->query('branch_uuid')) : '';

        $branchId = null;
        if ($branchUuid !== '') {
            $branch = Branch::query()
                ->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('uuid', $branchUuid)
                ->firstOrFail();
            $branchId = $branch->id;
        }

        $query = Bay::query()
            ->withoutGlobalScopes()
            ->with(['branch' => fn ($q) => $q->withoutGlobalScopes()])
            ->where('tenant_id', $tenantId)
            ->orderBy('code');

        if ($branchId !== null) {
            $query->where('branch_id', $branchId);
        }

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

        $base = Bay::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        if ($branchId !== null) {
            $base->where('branch_id', $branchId);
        }

        $summary = [
            'total' => (clone $base)->count(),
            'active' => (clone $base)->where('is_active', true)->count(),
            'inactive' => (clone $base)->where('is_active', false)->count(),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (Bay $bay) => $this->transform($bay))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'status' => $status !== '' ? $status : null,
                    'q' => $search !== '' ? $search : null,
                    'branch_uuid' => $branchUuid !== '' ? $branchUuid : null,
                ],
            ]
        );
    }

    public function store(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = $tenantContext->id();

        $data = $request->validate([
            'branch_uuid' => ['required', 'uuid'],
            'code' => ['required', 'string', 'max:30'],
            'name' => ['required', 'string', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $branch = Branch::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $data['branch_uuid'])
            ->firstOrFail();

        $code = strtoupper(trim($data['code']));

        $exists = Bay::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branch->id)
            ->where('code', $code)
            ->exists();

        if ($exists) {
            return ApiResponse::error(
                'A bay with this code already exists at this branch.',
                'VALIDATION_ERROR',
                422,
                ['code' => ['Bay code must be unique within the branch.']],
            );
        }

        $bay = Bay::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'branch_id' => $branch->id,
            'code' => $code,
            'name' => trim($data['name']),
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : true,
        ]);

        $bay->load(['branch' => fn ($q) => $q->withoutGlobalScopes()]);

        return ApiResponse::success($this->transform($bay), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = $tenantContext->id();

        $bay = Bay::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->firstOrFail();

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
            'code' => [
                'sometimes',
                'string',
                'max:30',
                Rule::unique('bays', 'code')
                    ->where(fn ($q) => $q->where('tenant_id', $tenantId)->where('branch_id', $bay->branch_id))
                    ->ignore($bay->id),
            ],
        ]);

        if (isset($data['code'])) {
            $data['code'] = strtoupper(trim($data['code']));
        }
        if (isset($data['name'])) {
            $data['name'] = trim($data['name']);
        }

        $bay->fill($data)->save();
        $bay->load(['branch' => fn ($q) => $q->withoutGlobalScopes()]);

        return ApiResponse::success($this->transform($bay));
    }

    protected function transform(Bay $bay): array
    {
        $branch = $bay->relationLoaded('branch') ? $bay->branch : null;

        return [
            'uuid' => $bay->uuid,
            'code' => $bay->code,
            'name' => $bay->name,
            'is_active' => (bool) $bay->is_active,
            'status' => $bay->is_active ? 'active' : 'inactive',
            'branch' => $branch ? [
                'uuid' => $branch->uuid,
                'code' => $branch->code,
                'name' => $branch->name,
            ] : null,
        ];
    }
}
