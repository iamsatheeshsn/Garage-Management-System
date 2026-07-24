<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Organization\Enums\BranchStatus;
use App\Domain\Organization\Models\Branch;
use App\Domain\Organization\Services\NumberSeriesService;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Models\Tenant;
use App\Domain\Tenancy\Services\PlanLimitService;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class BranchController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $tenant = $this->resolveTenantFilter($request);

        $query = Branch::query()
            ->withoutGlobalScopes()
            ->with('tenant.plan')
            ->orderBy('name');

        if ($tenant) {
            $query->where('tenant_id', $tenant->id);
        }

        $branches = $query->get()->map(fn (Branch $branch) => $this->transform($branch));

        $summaryQuery = Branch::query()->withoutGlobalScopes();
        if ($tenant) {
            $summaryQuery->where('tenant_id', $tenant->id);
        }

        $active = (clone $summaryQuery)->where('status', BranchStatus::Active->value)->count();
        $inactive = (clone $summaryQuery)->where('status', BranchStatus::Inactive->value)->count();
        $total = (clone $summaryQuery)->count();
        $garages = $tenant
            ? 1
            : (int) Branch::query()->withoutGlobalScopes()->selectRaw('count(distinct tenant_id) as c')->value('c');

        return ApiResponse::success([
            'scope' => $tenant ? [
                'mode' => 'tenant',
                'uuid' => $tenant->uuid,
                'slug' => $tenant->slug,
                'legal_name' => $tenant->legal_name,
            ] : [
                'mode' => 'platform',
                'uuid' => null,
                'slug' => null,
                'legal_name' => null,
            ],
            'summary' => [
                'branches_total' => $total,
                'branches_active' => $active,
                'branches_inactive' => $inactive,
                'garages_with_branches' => $garages,
            ],
            'branches' => $branches,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'tenant_uuid' => ['required', 'uuid', 'exists:tenants,uuid'],
            'code' => ['required', 'string', 'max:30'],
            'name' => ['required', 'string', 'max:150'],
            'phone' => ['nullable', 'string', 'max:30'],
            'email' => ['nullable', 'email', 'max:191'],
            'address_line1' => ['nullable', 'string', 'max:255'],
            'city' => ['nullable', 'string', 'max:100'],
            'state' => ['nullable', 'string', 'max:100'],
            'postal_code' => ['nullable', 'string', 'max:20'],
            'country_code' => ['nullable', 'string', 'size:2'],
            'timezone' => ['nullable', 'string', 'max:64'],
            'status' => ['nullable', Rule::in(['active', 'inactive'])],
        ]);

        $tenant = Tenant::query()->where('uuid', $data['tenant_uuid'])->firstOrFail();

        if ($error = app(PlanLimitService::class)->assertCanAddBranch($tenant)) {
            return $error;
        }

        $codeTaken = Branch::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->where('code', $data['code'])
            ->exists();

        if ($codeTaken) {
            return ApiResponse::error('Branch code already exists for this garage.', 'VALIDATION', 422, [
                'code' => ['Branch code already exists for this garage.'],
            ]);
        }

        $branch = Branch::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenant->id,
            'code' => strtoupper($data['code']),
            'name' => $data['name'],
            'phone' => $data['phone'] ?? null,
            'email' => $data['email'] ?? null,
            'address_line1' => $data['address_line1'] ?? null,
            'city' => $data['city'] ?? null,
            'state' => $data['state'] ?? null,
            'postal_code' => $data['postal_code'] ?? null,
            'country_code' => isset($data['country_code']) ? strtoupper($data['country_code']) : null,
            'timezone' => $data['timezone'] ?? $tenant->timezone,
            'status' => BranchStatus::from($data['status'] ?? BranchStatus::Active->value),
        ]);

        app(NumberSeriesService::class)->ensureDefaults($tenant->id, $branch->id);

        return ApiResponse::success($this->transform($branch->load('tenant.plan')), status: 201);
    }

    public function update(Request $request, string $uuid): JsonResponse
    {
        $branch = Branch::query()->withoutGlobalScopes()->with('tenant')->where('uuid', $uuid)->firstOrFail();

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

        if (isset($data['country_code'])) {
            $data['country_code'] = strtoupper($data['country_code']);
        }

        if (isset($data['status'])) {
            $data['status'] = BranchStatus::from($data['status']);
        }

        $branch->fill($data)->save();

        return ApiResponse::success($this->transform($branch->fresh()->load('tenant.plan')));
    }

    public function destroy(string $uuid): JsonResponse
    {
        $branch = Branch::query()->withoutGlobalScopes()->where('uuid', $uuid)->firstOrFail();
        $branch->delete();

        return ApiResponse::success([
            'uuid' => $uuid,
            'deleted' => true,
        ]);
    }

    protected function resolveTenantFilter(Request $request): ?Tenant
    {
        $uuid = $request->query('tenant_uuid');
        if (! is_string($uuid) || $uuid === '') {
            return null;
        }

        return Tenant::query()->where('uuid', $uuid)->first();
    }

    protected function transform(Branch $branch): array
    {
        $tenant = $branch->tenant;

        return [
            'uuid' => $branch->uuid,
            'code' => $branch->code,
            'name' => $branch->name,
            'status' => $branch->status instanceof BranchStatus ? $branch->status->value : (string) $branch->status,
            'phone' => $branch->phone,
            'email' => $branch->email,
            'address_line1' => $branch->address_line1,
            'city' => $branch->city,
            'state' => $branch->state,
            'postal_code' => $branch->postal_code,
            'country_code' => $branch->country_code,
            'timezone' => $branch->timezone,
            'tenant' => $tenant ? [
                'uuid' => $tenant->uuid,
                'slug' => $tenant->slug,
                'legal_name' => $tenant->legal_name,
                'plan' => $tenant->plan ? [
                    'code' => $tenant->plan->code,
                    'name' => $tenant->plan->name,
                ] : null,
            ] : null,
        ];
    }
}
