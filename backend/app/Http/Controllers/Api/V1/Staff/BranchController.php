<?php

namespace App\Http\Controllers\Api\V1\Staff;

use App\Domain\Organization\Enums\BranchStatus;
use App\Domain\Organization\Models\Branch;
use App\Domain\Organization\Services\NumberSeriesService;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\PlanLimitService;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class BranchController extends Controller
{
    public function index(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = $tenantContext->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';

        $query = Branch::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->orderBy('name');

        if ($status === 'active' || $status === 'inactive') {
            $query->where('status', $status);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($term) {
                $q->where('code', 'like', $term)
                    ->orWhere('name', 'like', $term)
                    ->orWhere('city', 'like', $term)
                    ->orWhere('phone', 'like', $term)
                    ->orWhere('email', 'like', $term);
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $base = Branch::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        $summary = [
            'total' => (clone $base)->count(),
            'active' => (clone $base)->where('status', BranchStatus::Active->value)->count(),
            'inactive' => (clone $base)->where('status', BranchStatus::Inactive->value)->count(),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (Branch $branch) => $this->transform($branch))->values(),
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

    public function store(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenant = $tenantContext->require();

        if ($error = app(PlanLimitService::class)->assertCanAddBranch($tenant)) {
            return $error;
        }

        $data = $request->validate([
            'code' => [
                'required', 'string', 'max:30',
                Rule::unique('branches', 'code')->where(fn ($q) => $q->where('tenant_id', $tenant->id)),
            ],
            'name' => ['required', 'string', 'max:150'],
            'phone' => ['nullable', 'string', 'max:30'],
            'email' => ['nullable', 'email', 'max:191'],
            'address_line1' => ['nullable', 'string', 'max:255'],
            'city' => ['nullable', 'string', 'max:100'],
            'state' => ['nullable', 'string', 'max:100'],
            'postal_code' => ['nullable', 'string', 'max:20'],
            'country_code' => ['nullable', 'string', 'size:2'],
            'timezone' => ['nullable', 'string', 'max:64'],
        ]);

        $branch = Branch::query()->withoutGlobalScopes()->create([
            ...$data,
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenant->id,
            'status' => BranchStatus::Active,
            'timezone' => $data['timezone'] ?? $tenant->timezone,
        ]);

        app(NumberSeriesService::class)->ensureDefaults($tenant->id, $branch->id);

        return ApiResponse::success($this->transform($branch), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $branch = Branch::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantContext->id())
            ->where('uuid', $uuid)
            ->firstOrFail();

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:150'],
            'phone' => ['nullable', 'string', 'max:30'],
            'email' => ['nullable', 'email', 'max:191'],
            'address_line1' => ['nullable', 'string', 'max:255'],
            'city' => ['nullable', 'string', 'max:100'],
            'state' => ['nullable', 'string', 'max:100'],
            'postal_code' => ['nullable', 'string', 'max:20'],
            'country_code' => ['nullable', 'string', 'size:2'],
            'timezone' => ['nullable', 'string', 'max:64'],
            'status' => ['sometimes', Rule::in(['active', 'inactive'])],
        ]);

        $branch->fill($data)->save();

        return ApiResponse::success($this->transform($branch->fresh()));
    }

    protected function transform(Branch $branch): array
    {
        return [
            'uuid' => $branch->uuid,
            'code' => $branch->code,
            'name' => $branch->name,
            'status' => $branch->status->value,
            'phone' => $branch->phone,
            'email' => $branch->email,
            'address_line1' => $branch->address_line1,
            'city' => $branch->city,
            'state' => $branch->state,
            'postal_code' => $branch->postal_code,
            'country_code' => $branch->country_code,
            'timezone' => $branch->timezone,
        ];
    }
}
