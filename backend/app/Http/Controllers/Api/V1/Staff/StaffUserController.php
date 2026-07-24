<?php

namespace App\Http\Controllers\Api\V1\Staff;

use App\Domain\Identity\Enums\StaffUserStatus;
use App\Domain\Identity\Models\Role;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Identity\Services\RbacService;
use App\Domain\Organization\Models\Branch;
use App\Domain\Shared\Services\AuditLogger;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\PlanLimitService;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class StaffUserController extends Controller
{
    public function index(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = (int) $tenantContext->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $branchUuid = is_string($request->query('branch_uuid')) ? trim($request->query('branch_uuid')) : '';
        $roleCode = is_string($request->query('role_code')) ? trim($request->query('role_code')) : '';

        $query = StaffUser::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with([
                'roles' => fn ($q) => $q->withoutGlobalScopes(),
                'branches' => fn ($q) => $q->withoutGlobalScopes(),
            ])
            ->orderBy('name');

        if ($status !== '' && in_array($status, ['invited', 'active', 'disabled'], true)) {
            $query->where('status', $status);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($term) {
                $q->where('name', 'like', $term)
                    ->orWhere('email', 'like', $term)
                    ->orWhere('phone', 'like', $term);
            });
        }

        if ($branchUuid !== '') {
            $query->whereHas('branches', function ($q) use ($tenantId, $branchUuid) {
                $q->withoutGlobalScopes()
                    ->where('branches.tenant_id', $tenantId)
                    ->where('branches.uuid', $branchUuid);
            });
        }

        if ($roleCode !== '') {
            $query->whereHas('roles', function ($q) use ($tenantId, $roleCode) {
                $q->withoutGlobalScopes()
                    ->where('roles.tenant_id', $tenantId)
                    ->where('roles.code', $roleCode);
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $base = StaffUser::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        $summary = [
            'total' => (clone $base)->count(),
            'active' => (clone $base)->where('status', StaffUserStatus::Active)->count(),
            'invited' => (clone $base)->where('status', StaffUserStatus::Invited)->count(),
            'disabled' => (clone $base)->where('status', StaffUserStatus::Disabled)->count(),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (StaffUser $user) => $this->transform($user))->values(),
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
                    'role_code' => $roleCode !== '' ? $roleCode : null,
                ],
            ]
        );
    }

    public function show(string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $user = $this->findUser($uuid, (int) $tenantContext->id());

        if ($user === null) {
            return ApiResponse::error('Staff user not found.', 'USER_NOT_FOUND', 404);
        }

        return ApiResponse::success($this->transform($user, true));
    }

    public function store(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenant = $tenantContext->require();

        if ($error = app(PlanLimitService::class)->assertCanAddStaffUser($tenant)) {
            return $error;
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => [
                'required', 'email', 'max:191',
                Rule::unique('staff_users', 'email')->where(fn ($q) => $q->where('tenant_id', $tenant->id)),
            ],
            'phone' => ['nullable', 'string', 'max:30'],
            'password' => ['required', 'string', 'min:8'],
            'role_codes' => ['required', 'array', 'min:1'],
            'role_codes.*' => ['string'],
            'branch_uuids' => ['required', 'array', 'min:1'],
            'branch_uuids.*' => ['uuid'],
            'default_branch_uuid' => ['nullable', 'uuid'],
        ]);

        $roles = Role::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->whereIn('code', $data['role_codes'])
            ->get();

        if ($roles->count() !== count(array_unique($data['role_codes']))) {
            return ApiResponse::error('One or more roles are invalid.', 'INVALID_ROLES', 422);
        }

        $branches = Branch::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->whereIn('uuid', $data['branch_uuids'])
            ->get();

        if ($branches->count() !== count(array_unique($data['branch_uuids']))) {
            return ApiResponse::error('One or more branches are invalid.', 'INVALID_BRANCHES', 422);
        }

        $defaultBranch = isset($data['default_branch_uuid'])
            ? $branches->firstWhere('uuid', $data['default_branch_uuid'])
            : $branches->first();

        $user = StaffUser::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenant->id,
            'name' => $data['name'],
            'email' => $data['email'],
            'phone' => $data['phone'] ?? null,
            'password' => $data['password'],
            'status' => StaffUserStatus::Active,
            'default_branch_id' => $defaultBranch?->id,
        ]);

        $user->roles()->sync($roles->pluck('id'));
        $sync = [];
        foreach ($branches as $branch) {
            $sync[$branch->id] = ['is_primary' => $defaultBranch && $branch->id === $defaultBranch->id];
        }
        $user->branches()->sync($sync);

        $user->load([
            'roles' => fn ($q) => $q->withoutGlobalScopes(),
            'branches' => fn ($q) => $q->withoutGlobalScopes(),
        ]);

        return ApiResponse::success($this->transform($user, true), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = (int) $tenantContext->id();
        $user = $this->findUser($uuid, $tenantId);

        if ($user === null) {
            return ApiResponse::error('Staff user not found.', 'USER_NOT_FOUND', 404);
        }

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:150'],
            'phone' => ['nullable', 'string', 'max:30'],
            'status' => ['sometimes', Rule::enum(StaffUserStatus::class)],
            'role_codes' => ['sometimes', 'array', 'min:1'],
            'role_codes.*' => ['string'],
            'branch_uuids' => ['sometimes', 'array', 'min:1'],
            'branch_uuids.*' => ['uuid'],
            'default_branch_uuid' => ['nullable', 'uuid'],
        ]);

        if (array_key_exists('name', $data)) {
            $user->name = $data['name'];
        }
        if (array_key_exists('phone', $data)) {
            $user->phone = $data['phone'];
        }
        if (array_key_exists('status', $data)) {
            $user->status = $data['status'];
        }

        if (isset($data['role_codes'])) {
            $result = app(RbacService::class)->syncUserRoles($user, $data['role_codes'], $tenantId);
            if ($result instanceof JsonResponse) {
                return $result;
            }
            $user = $result;
        }

        if (isset($data['branch_uuids'])) {
            $branches = Branch::query()
                ->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->whereIn('uuid', $data['branch_uuids'])
                ->get();

            if ($branches->count() !== count(array_unique($data['branch_uuids']))) {
                return ApiResponse::error('One or more branches are invalid.', 'INVALID_BRANCHES', 422);
            }

            $defaultBranch = isset($data['default_branch_uuid'])
                ? $branches->firstWhere('uuid', $data['default_branch_uuid'])
                : $branches->first();

            $sync = [];
            foreach ($branches as $branch) {
                $sync[$branch->id] = ['is_primary' => $defaultBranch && $branch->id === $defaultBranch->id];
            }
            $user->branches()->sync($sync);
            $user->default_branch_id = $defaultBranch?->id;
        }

        $user->save();
        $user->load([
            'roles' => fn ($q) => $q->withoutGlobalScopes(),
            'branches' => fn ($q) => $q->withoutGlobalScopes(),
        ]);

        return ApiResponse::success($this->transform($user, true));
    }

    public function syncRoles(Request $request, string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $data = $request->validate([
            'role_codes' => ['required', 'array', 'min:1'],
            'role_codes.*' => ['string'],
        ]);

        $user = $this->findUser($uuid, (int) $tenantContext->id());

        if ($user === null) {
            return ApiResponse::error('Staff user not found.', 'USER_NOT_FOUND', 404);
        }

        $before = $user->roles->pluck('code')->values()->all();
        $result = app(RbacService::class)->syncUserRoles($user, $data['role_codes'], (int) $tenantContext->id());

        if ($result instanceof JsonResponse) {
            return $result;
        }

        /** @var StaffUser|null $actor */
        $actor = $request->user();

        app(AuditLogger::class)->log(
            action: 'staff.roles_updated',
            tenantId: $tenantContext->id(),
            actorType: 'staff_user',
            actorId: $actor?->id,
            entity: $result,
            before: ['role_codes' => $before],
            after: ['role_codes' => $result->roles->pluck('code')->values()->all()],
            request: $request
        );

        return ApiResponse::success($this->transform($result, true));
    }

    protected function findUser(string $uuid, int $tenantId): ?StaffUser
    {
        return StaffUser::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->with([
                'roles' => fn ($q) => $q->withoutGlobalScopes()->with('permissions'),
                'branches' => fn ($q) => $q->withoutGlobalScopes(),
            ])
            ->first();
    }

    protected function transform(StaffUser $user, bool $withPermissions = false): array
    {
        $payload = [
            'uuid' => $user->uuid,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'status' => $user->status->value,
            'roles' => $user->roles->map(fn ($r) => [
                'code' => $r->code,
                'name' => $r->name,
                'uuid' => $r->uuid,
            ])->values(),
            'branches' => $user->branches->map(fn ($b) => [
                'uuid' => $b->uuid,
                'code' => $b->code,
                'name' => $b->name,
            ])->values(),
        ];

        if ($withPermissions) {
            $payload['permissions'] = app(RbacService::class)->permissionCodesFor($user)->values()->all();
        }

        return $payload;
    }
}
