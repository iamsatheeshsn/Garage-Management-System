<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Identity\Enums\StaffUserStatus;
use App\Domain\Identity\Models\Role;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Identity\Services\RbacService;
use App\Domain\Organization\Enums\BranchStatus;
use App\Domain\Organization\Models\Branch;
use App\Domain\Organization\Services\NumberSeriesService;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Enums\TenantStatus;
use App\Domain\Tenancy\Models\Plan;
use App\Domain\Tenancy\Models\Tenant;
use App\Domain\Tenancy\Services\TenantSettingsService;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class TenantController extends Controller
{
    public function index(): JsonResponse
    {
        $tenants = Tenant::query()
            ->with('plan')
            ->orderBy('legal_name')
            ->get()
            ->map(fn (Tenant $tenant) => $this->transform($tenant));

        return ApiResponse::success($tenants);
    }

    public function show(string $uuid): JsonResponse
    {
        $tenant = Tenant::query()->with('plan')->where('uuid', $uuid)->firstOrFail();

        $branches = Branch::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->orderBy('name')
            ->get()
            ->map(fn (Branch $b) => [
                'uuid' => $b->uuid,
                'code' => $b->code,
                'name' => $b->name,
                'status' => $b->status instanceof BranchStatus ? $b->status->value : (string) $b->status,
                'city' => $b->city,
            ])
            ->values()
            ->all();

        $staffCount = StaffUser::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->count();

        return ApiResponse::success([
            ...$this->transform($tenant),
            'locale' => $tenant->locale,
            'tax_id' => $tenant->tax_id,
            'usage' => [
                'branches' => count($branches),
                'staff_users' => $staffCount,
            ],
            'branches' => $branches,
        ]);
    }

    public function update(Request $request, string $uuid): JsonResponse
    {
        $tenant = Tenant::query()->where('uuid', $uuid)->firstOrFail();

        $data = $request->validate([
            'legal_name' => ['sometimes', 'string', 'max:255'],
            'trade_name' => ['nullable', 'string', 'max:255'],
            'timezone' => ['sometimes', 'string', 'max:64'],
            'currency_code' => ['sometimes', 'string', 'size:3'],
            'locale' => ['sometimes', 'string', 'max:20'],
            'tax_id' => ['nullable', 'string', 'max:100'],
            'plan_code' => ['sometimes', 'string', 'exists:plans,code'],
            'status' => ['sometimes', Rule::in(['trial', 'active', 'past_due', 'suspended', 'cancelled', 'archived'])],
        ]);

        if (isset($data['currency_code'])) {
            $data['currency_code'] = strtoupper($data['currency_code']);
        }

        if (isset($data['plan_code'])) {
            $plan = Plan::query()->where('code', $data['plan_code'])->firstOrFail();
            $tenant->plan_id = $plan->id;
            unset($data['plan_code']);
        }

        if (isset($data['status'])) {
            $tenant->status = TenantStatus::from($data['status']);
            $tenant->suspended_at = $tenant->status === TenantStatus::Suspended ? now() : null;
            unset($data['status']);
        }

        $tenant->fill($data)->save();

        return $this->show($tenant->uuid);
    }

    public function destroy(string $uuid): JsonResponse
    {
        $tenant = Tenant::query()->where('uuid', $uuid)->firstOrFail();
        $tenant->delete();

        return ApiResponse::success([
            'uuid' => $uuid,
            'deleted' => true,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'slug' => ['required', 'alpha_dash', 'max:63', 'unique:tenants,slug'],
            'legal_name' => ['required', 'string', 'max:255'],
            'trade_name' => ['nullable', 'string', 'max:255'],
            'plan_code' => ['required', 'string', 'exists:plans,code'],
            'timezone' => ['nullable', 'string', 'max:64'],
            'currency_code' => ['nullable', 'string', 'size:3'],
            'owner_name' => ['required', 'string', 'max:150'],
            'owner_email' => ['required', 'email', 'max:191'],
            'owner_password' => ['required', 'string', 'min:8'],
            'branch_name' => ['nullable', 'string', 'max:150'],
        ]);

        $plan = Plan::query()->where('code', $data['plan_code'])->firstOrFail();

        $tenant = DB::transaction(function () use ($data, $plan) {
            $tenant = Tenant::query()->create([
                'uuid' => (string) Str::uuid(),
                'slug' => strtolower($data['slug']),
                'legal_name' => $data['legal_name'],
                'trade_name' => $data['trade_name'] ?? null,
                'status' => TenantStatus::Trial,
                'plan_id' => $plan->id,
                'timezone' => $data['timezone'] ?? 'UTC',
                'currency_code' => strtoupper($data['currency_code'] ?? 'INR'),
                'locale' => 'en',
                'trial_ends_at' => now()->addDays(14),
            ]);

            app(RbacService::class)->provisionTenantRoles($tenant);
            app(TenantSettingsService::class)->seedDefaults($tenant);

            $branch = Branch::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'code' => 'HQ',
                'name' => $data['branch_name'] ?? 'Head Office',
                'status' => BranchStatus::Active,
            ]);

            app(NumberSeriesService::class)->ensureDefaults($tenant->id, $branch->id);

            $ownerRole = Role::query()
                ->withoutGlobalScopes()
                ->where('tenant_id', $tenant->id)
                ->where('code', 'tenant_owner')
                ->firstOrFail();

            $owner = StaffUser::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'name' => $data['owner_name'],
                'email' => $data['owner_email'],
                'password' => $data['owner_password'],
                'status' => StaffUserStatus::Active,
                'default_branch_id' => $branch->id,
            ]);

            $owner->roles()->sync([$ownerRole->id]);
            $owner->branches()->sync([$branch->id => ['is_primary' => true]]);

            return $tenant->load('plan');
        });

        return ApiResponse::success($this->transform($tenant), status: 201);
    }

    public function updateStatus(Request $request, string $uuid): JsonResponse
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(['trial', 'active', 'past_due', 'suspended', 'cancelled', 'archived'])],
        ]);

        $tenant = Tenant::query()->where('uuid', $uuid)->firstOrFail();
        $tenant->status = TenantStatus::from($data['status']);
        $tenant->suspended_at = $tenant->status === TenantStatus::Suspended ? now() : null;

        if ($tenant->status === TenantStatus::Active) {
            // Converting from trial — clear trial clock when activating
            if ($request->boolean('clear_trial')) {
                $tenant->trial_ends_at = null;
            }
        }

        $tenant->save();

        return ApiResponse::success($this->transform($tenant->load('plan')));
    }

    public function extendTrial(Request $request, string $uuid): JsonResponse
    {
        $data = $request->validate([
            'days' => ['nullable', 'integer', 'min:1', 'max:365'],
        ]);

        $days = (int) ($data['days'] ?? 14);
        $tenant = Tenant::query()->where('uuid', $uuid)->firstOrFail();

        $base = $tenant->trial_ends_at && $tenant->trial_ends_at->isFuture()
            ? $tenant->trial_ends_at
            : now();

        $tenant->status = TenantStatus::Trial;
        $tenant->trial_ends_at = $base->copy()->addDays($days);
        $tenant->suspended_at = null;
        $tenant->save();

        return ApiResponse::success($this->transform($tenant->load('plan')));
    }

    protected function transform(Tenant $tenant): array
    {
        return [
            'uuid' => $tenant->uuid,
            'slug' => $tenant->slug,
            'legal_name' => $tenant->legal_name,
            'trade_name' => $tenant->trade_name,
            'status' => $tenant->status->value,
            'timezone' => $tenant->timezone,
            'currency_code' => $tenant->currency_code,
            'plan' => $tenant->plan ? [
                'code' => $tenant->plan->code,
                'name' => $tenant->plan->name,
            ] : null,
            'trial_ends_at' => $tenant->trial_ends_at?->toIso8601String(),
        ];
    }
}
