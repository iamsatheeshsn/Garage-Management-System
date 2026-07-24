<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Identity\Models\PlatformUser;
use App\Domain\Identity\Models\Role;
use App\Domain\Identity\Services\RbacService;
use App\Domain\Shared\Support\ApiResponse;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class PlatformUserController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $q = PlatformUser::query()->orderBy('name');

        if ($search = $request->query('q')) {
            $q->where(function ($query) use ($search) {
                $query->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
            });
        }

        if (is_string($role = $request->query('role')) && $role !== '') {
            $q->where('role', $role);
        }

        if ($request->query('is_active') !== null && $request->query('is_active') !== '') {
            $q->where('is_active', filter_var($request->query('is_active'), FILTER_VALIDATE_BOOLEAN));
        }

        $items = $q->paginate(min((int) $request->query('per_page', 10), 100));

        $all = PlatformUser::query();
        $active = (clone $all)->where('is_active', true)->count();
        $inactive = (clone $all)->where('is_active', false)->count();
        $owners = (clone $all)->where('role', RbacService::PLATFORM_OWNER_ROLE_CODE)->count();

        $roles = Role::query()
            ->withoutGlobalScopes()
            ->where('realm', Role::REALM_PLATFORM)
            ->orderBy('name')
            ->get(['uuid', 'code', 'name'])
            ->map(fn (Role $r) => [
                'uuid' => $r->uuid,
                'code' => $r->code,
                'name' => $r->name,
                'is_locked' => $r->code === RbacService::PLATFORM_OWNER_ROLE_CODE,
            ])
            ->values()
            ->all();

        return ApiResponse::success(
            [
                'summary' => [
                    'total' => $all->count(),
                    'active' => $active,
                    'inactive' => $inactive,
                    'owners' => $owners,
                ],
                'roles' => $roles,
                'users' => $items->getCollection()->map(fn (PlatformUser $u) => $this->transform($u))->values(),
                'generated_at' => now()->toIso8601String(),
            ],
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
            ]
        );
    }

    public function store(Request $request): JsonResponse
    {
        $roleCodes = $this->platformRoleCodes();

        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'email', 'max:191', 'unique:platform_users,email'],
            'password' => ['required', 'string', 'min:8', 'max:100'],
            'role' => ['required', 'string', Rule::in($roleCodes)],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $user = PlatformUser::query()->create([
            'uuid' => (string) Str::uuid(),
            'name' => $data['name'],
            'email' => strtolower($data['email']),
            'password' => $data['password'],
            'role' => $data['role'],
            'is_active' => $data['is_active'] ?? true,
        ]);

        return ApiResponse::success($this->transform($user), status: 201);
    }

    public function update(Request $request, string $uuid): JsonResponse
    {
        $user = PlatformUser::query()->where('uuid', $uuid)->firstOrFail();
        $roleCodes = $this->platformRoleCodes();

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:150'],
            'email' => ['sometimes', 'email', 'max:191', Rule::unique('platform_users', 'email')->ignore($user->id)],
            'password' => ['nullable', 'string', 'min:8', 'max:100'],
            'role' => ['sometimes', 'string', Rule::in($roleCodes)],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        /** @var PlatformUser $actor */
        $actor = $request->user();

        if ($actor->id === $user->id && array_key_exists('is_active', $data) && ! $data['is_active']) {
            throw ValidationException::withMessages([
                'is_active' => ['You cannot deactivate your own account.'],
            ]);
        }

        if (
            $user->role === RbacService::PLATFORM_OWNER_ROLE_CODE
            && isset($data['role'])
            && $data['role'] !== RbacService::PLATFORM_OWNER_ROLE_CODE
            && $this->ownerCount() <= 1
        ) {
            throw ValidationException::withMessages([
                'role' => ['At least one Platform Owner must remain.'],
            ]);
        }

        if (
            $user->role === RbacService::PLATFORM_OWNER_ROLE_CODE
            && array_key_exists('is_active', $data)
            && ! $data['is_active']
            && $this->ownerCount() <= 1
        ) {
            throw ValidationException::withMessages([
                'is_active' => ['Cannot deactivate the last Platform Owner.'],
            ]);
        }

        if (isset($data['name'])) {
            $user->name = $data['name'];
        }
        if (isset($data['email'])) {
            $user->email = strtolower($data['email']);
        }
        if (isset($data['role'])) {
            $user->role = $data['role'];
        }
        if (array_key_exists('is_active', $data)) {
            $user->is_active = (bool) $data['is_active'];
        }
        if (! empty($data['password'])) {
            $user->password = $data['password'];
        }

        $user->save();

        return ApiResponse::success($this->transform($user->fresh()));
    }

    public function destroy(Request $request, string $uuid): JsonResponse
    {
        $user = PlatformUser::query()->where('uuid', $uuid)->firstOrFail();

        /** @var PlatformUser $actor */
        $actor = $request->user();

        if ($actor->id === $user->id) {
            return ApiResponse::error('You cannot delete your own account.', 'CANNOT_DELETE_SELF', 422);
        }

        if (
            $user->role === RbacService::PLATFORM_OWNER_ROLE_CODE
            && $this->ownerCount() <= 1
        ) {
            return ApiResponse::error('Cannot delete the last Platform Owner.', 'LAST_OWNER', 422);
        }

        $user->tokens()->delete();
        $user->delete();

        return ApiResponse::success(['deleted' => true]);
    }

    protected function transform(PlatformUser $user): array
    {
        $role = Role::query()
            ->withoutGlobalScopes()
            ->where('realm', Role::REALM_PLATFORM)
            ->where('code', $user->role)
            ->first();

        return [
            'uuid' => $user->uuid,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role,
            'role_name' => $role?->name ?? $user->role,
            'is_active' => (bool) $user->is_active,
            'last_login_at' => optional($user->last_login_at)?->toIso8601String(),
            'created_at' => optional($user->created_at)?->toIso8601String(),
        ];
    }

    /** @return list<string> */
    protected function platformRoleCodes(): array
    {
        return Role::query()
            ->withoutGlobalScopes()
            ->where('realm', Role::REALM_PLATFORM)
            ->pluck('code')
            ->all();
    }

    protected function ownerCount(): int
    {
        return PlatformUser::query()
            ->where('role', RbacService::PLATFORM_OWNER_ROLE_CODE)
            ->where('is_active', true)
            ->count();
    }
}
