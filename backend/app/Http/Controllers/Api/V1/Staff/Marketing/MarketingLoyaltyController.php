<?php

namespace App\Http\Controllers\Api\V1\Staff\Marketing;

use App\Domain\Crm\Models\Customer;
use App\Domain\Marketing\Models\LoyaltyMember;
use App\Domain\Marketing\Models\LoyaltyPointEntry;
use App\Domain\Marketing\Models\LoyaltyProgram;
use App\Domain\Marketing\Models\LoyaltyTier;
use App\Domain\Organization\Models\Branch;
use App\Domain\Organization\Services\NumberSeriesService;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class MarketingLoyaltyController extends Controller
{
    public function overview(TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $program = $this->ensureProgram($tenantId);
        $members = LoyaltyMember::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        $tiers = LoyaltyTier::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);

        $summary = [
            'members' => (clone $members)->count(),
            'active' => (clone $members)->where('status', 'active')->count(),
            'suspended' => (clone $members)->where('status', 'suspended')->count(),
            'closed' => (clone $members)->where('status', 'closed')->count(),
            'tiers' => (clone $tiers)->where('is_active', true)->count(),
            'points_balance' => (int) (clone $members)->sum('points_balance'),
            'lifetime_earned' => (int) (clone $members)->sum('lifetime_earned'),
            'lifetime_redeemed' => (int) (clone $members)->sum('lifetime_redeemed'),
            'program_active' => (bool) $program->is_active,
        ];

        return ApiResponse::success([
            'program' => $this->transformProgram($program),
            'summary' => $summary,
        ]);
    }

    public function updateProgram(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $program = $this->ensureProgram($tenantId);

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'is_active' => ['sometimes', 'boolean'],
            'earn_spend_amount' => ['sometimes', 'numeric', 'min:0.01'],
            'earn_points' => ['sometimes', 'integer', 'min:1'],
            'point_value' => ['sometimes', 'numeric', 'min:0'],
            'min_redeem_points' => ['sometimes', 'integer', 'min:1'],
            'welcome_bonus_points' => ['sometimes', 'integer', 'min:0'],
            'points_expiry_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'terms' => ['nullable', 'string', 'max:5000'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        foreach ($data as $key => $value) {
            $program->{$key} = $value;
        }
        $program->save();

        return ApiResponse::success($this->transformProgram($program->fresh()));
    }

    public function tiersIndex(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';

        $query = LoyaltyTier::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->withCount(['members' => fn ($q) => $q->withoutGlobalScopes()->where('tenant_id', $tenantId)])
            ->orderBy('sort_order')
            ->orderBy('min_points');

        if ($search !== '') {
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($term) {
                $q->where('code', 'like', $term)
                    ->orWhere('name', 'like', $term)
                    ->orWhere('benefits', 'like', $term);
            });
        }

        $items = $query->get();

        return ApiResponse::success(
            $items->map(fn (LoyaltyTier $t) => $this->transformTier($t))->values(),
            ['total' => $items->count()]
        );
    }

    public function storeTier(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $data = $request->validate([
            'code' => [
                'required', 'string', 'max:40', 'regex:/^[A-Za-z0-9_-]+$/',
                Rule::unique('loyalty_tiers', 'code')->where(fn ($q) => $q->where('tenant_id', $tenantId)->whereNull('deleted_at')),
            ],
            'name' => ['required', 'string', 'max:80'],
            'min_points' => ['required', 'integer', 'min:0'],
            'earn_multiplier' => ['nullable', 'numeric', 'min:0.1', 'max:10'],
            'benefits' => ['nullable', 'string', 'max:500'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:1000'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $tier = LoyaltyTier::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'code' => strtoupper(trim($data['code'])),
            'name' => trim($data['name']),
            'min_points' => (int) $data['min_points'],
            'earn_multiplier' => round((float) ($data['earn_multiplier'] ?? 1), 2),
            'benefits' => $data['benefits'] ?? null,
            'sort_order' => (int) ($data['sort_order'] ?? 0),
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : true,
        ]);

        return ApiResponse::success($this->transformTier($tier), status: 201);
    }

    public function updateTier(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $tier = LoyaltyTier::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->first();
        if (! $tier) {
            return ApiResponse::error('Tier not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'code' => [
                'sometimes', 'string', 'max:40', 'regex:/^[A-Za-z0-9_-]+$/',
                Rule::unique('loyalty_tiers', 'code')->where(fn ($q) => $q->where('tenant_id', $tenantId)->whereNull('deleted_at'))->ignore($tier->id),
            ],
            'name' => ['sometimes', 'string', 'max:80'],
            'min_points' => ['sometimes', 'integer', 'min:0'],
            'earn_multiplier' => ['nullable', 'numeric', 'min:0.1', 'max:10'],
            'benefits' => ['nullable', 'string', 'max:500'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:1000'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if (isset($data['code'])) {
            $tier->code = strtoupper(trim($data['code']));
        }
        if (isset($data['name'])) {
            $tier->name = trim($data['name']);
        }
        if (isset($data['min_points'])) {
            $tier->min_points = (int) $data['min_points'];
        }
        if (array_key_exists('earn_multiplier', $data)) {
            $tier->earn_multiplier = round((float) ($data['earn_multiplier'] ?? 1), 2);
        }
        if (array_key_exists('benefits', $data)) {
            $tier->benefits = $data['benefits'];
        }
        if (array_key_exists('sort_order', $data)) {
            $tier->sort_order = (int) ($data['sort_order'] ?? 0);
        }
        if (array_key_exists('is_active', $data)) {
            $tier->is_active = (bool) $data['is_active'];
        }
        $tier->save();

        return ApiResponse::success($this->transformTier($tier->fresh()));
    }

    public function destroyTier(string $uuid, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $tier = LoyaltyTier::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->withCount(['members' => fn ($q) => $q->withoutGlobalScopes()->where('tenant_id', $tenantId)])
            ->first();
        if (! $tier) {
            return ApiResponse::error('Tier not found.', 'NOT_FOUND', 404);
        }
        if ((int) $tier->members_count > 0) {
            return ApiResponse::error('Cannot delete a tier that still has members. Deactivate it instead.', 'HAS_MEMBERS', 422);
        }

        $tier->delete();

        return ApiResponse::success(['deleted' => true]);
    }

    public function membersIndex(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $tierUuid = is_string($request->query('tier_uuid')) ? trim($request->query('tier_uuid')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';

        $query = LoyaltyMember::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with([
                'customer' => fn ($q) => $q->withoutGlobalScopes(),
                'tier' => fn ($q) => $q->withoutGlobalScopes(),
            ])
            ->orderByDesc('points_balance')
            ->orderByDesc('id');

        if ($status !== '' && in_array($status, LoyaltyMember::STATUSES, true)) {
            $query->where('status', $status);
        }

        if ($tierUuid !== '') {
            $tierId = LoyaltyTier::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('uuid', $tierUuid)
                ->value('id');
            if ($tierId) {
                $query->where('loyalty_tier_id', $tierId);
            } else {
                $query->whereRaw('1 = 0');
            }
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($term, $tenantId) {
                $q->where('member_code', 'like', $term)
                    ->orWhere('notes', 'like', $term)
                    ->orWhereHas('customer', function ($cq) use ($term, $tenantId) {
                        $cq->withoutGlobalScopes()
                            ->where('tenant_id', $tenantId)
                            ->where(function ($inner) use ($term) {
                                $inner->where('display_name', 'like', $term)
                                    ->orWhere('phone', 'like', $term)
                                    ->orWhere('email', 'like', $term);
                            });
                    });
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));
        $base = LoyaltyMember::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        $summary = [
            'total' => (clone $base)->count(),
            'active' => (clone $base)->where('status', 'active')->count(),
            'suspended' => (clone $base)->where('status', 'suspended')->count(),
            'closed' => (clone $base)->where('status', 'closed')->count(),
            'points_balance' => (int) (clone $base)->sum('points_balance'),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (LoyaltyMember $m) => $this->transformMember($m))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'status' => $status !== '' ? $status : null,
                    'tier_uuid' => $tierUuid !== '' ? $tierUuid : null,
                    'q' => $search !== '' ? $search : null,
                ],
            ]
        );
    }

    public function storeMember(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $program = $this->ensureProgram($tenantId);

        $data = $request->validate([
            'customer_uuid' => ['required', 'uuid'],
            'status' => ['sometimes', Rule::in(LoyaltyMember::STATUSES)],
            'enrolled_on' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'welcome_bonus' => ['sometimes', 'boolean'],
        ]);

        $customer = Customer::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $data['customer_uuid'])
            ->first();
        if (! $customer) {
            return ApiResponse::error('Customer not found.', 'NOT_FOUND', 404);
        }

        $exists = LoyaltyMember::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('customer_id', $customer->id)
            ->exists();
        if ($exists) {
            return ApiResponse::error('This customer is already enrolled in loyalty.', 'DUPLICATE_MEMBER', 422);
        }

        $member = DB::transaction(function () use ($data, $tenantId, $customer, $program) {
            $code = app(NumberSeriesService::class)->allocate(
                $tenantId,
                $this->defaultBranchId($tenantId),
                'loyalty_member'
            );

            $welcome = ! empty($data['welcome_bonus']) ? (int) $program->welcome_bonus_points : 0;

            $member = LoyaltyMember::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenantId,
                'customer_id' => $customer->id,
                'loyalty_tier_id' => $this->resolveTierId($tenantId, $welcome),
                'member_code' => $code,
                'status' => $data['status'] ?? 'active',
                'points_balance' => $welcome,
                'lifetime_earned' => $welcome,
                'lifetime_redeemed' => 0,
                'enrolled_on' => $data['enrolled_on'] ?? now()->toDateString(),
                'notes' => $data['notes'] ?? null,
            ]);

            if ($welcome > 0) {
                LoyaltyPointEntry::query()->withoutGlobalScopes()->create([
                    'uuid' => (string) Str::uuid(),
                    'tenant_id' => $tenantId,
                    'loyalty_member_id' => $member->id,
                    'entry_type' => 'bonus',
                    'points' => $welcome,
                    'balance_after' => $welcome,
                    'reason' => 'Welcome bonus',
                ]);
            }

            return $member;
        });

        $member->load([
            'customer' => fn ($q) => $q->withoutGlobalScopes(),
            'tier' => fn ($q) => $q->withoutGlobalScopes(),
        ]);

        return ApiResponse::success($this->transformMember($member), status: 201);
    }

    public function updateMember(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $member = $this->findMember($uuid, $tenantId);
        if (! $member) {
            return ApiResponse::error('Loyalty member not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'status' => ['sometimes', Rule::in(LoyaltyMember::STATUSES)],
            'tier_uuid' => ['nullable', 'uuid'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'enrolled_on' => ['nullable', 'date'],
        ]);

        if (isset($data['status'])) {
            $member->status = $data['status'];
        }
        if (array_key_exists('notes', $data)) {
            $member->notes = $data['notes'];
        }
        if (array_key_exists('enrolled_on', $data) && $data['enrolled_on']) {
            $member->enrolled_on = $data['enrolled_on'];
        }
        if (array_key_exists('tier_uuid', $data)) {
            if ($data['tier_uuid']) {
                $tier = LoyaltyTier::query()->withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->where('uuid', $data['tier_uuid'])
                    ->first();
                if (! $tier) {
                    return ApiResponse::error('Tier not found.', 'NOT_FOUND', 404);
                }
                $member->loyalty_tier_id = $tier->id;
            } else {
                $member->loyalty_tier_id = null;
            }
        }
        $member->save();

        $member->load([
            'customer' => fn ($q) => $q->withoutGlobalScopes(),
            'tier' => fn ($q) => $q->withoutGlobalScopes(),
        ]);

        return ApiResponse::success($this->transformMember($member));
    }

    public function adjustPoints(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $member = $this->findMember($uuid, $tenantId);
        if (! $member) {
            return ApiResponse::error('Loyalty member not found.', 'NOT_FOUND', 404);
        }
        if ($member->status === 'closed') {
            return ApiResponse::error('Cannot adjust points for a closed membership.', 'CLOSED', 422);
        }

        $program = $this->ensureProgram($tenantId);
        $data = $request->validate([
            'entry_type' => ['required', Rule::in(LoyaltyPointEntry::TYPES)],
            'points' => ['required', 'integer', 'min:1'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        $delta = (int) $data['points'];
        if ($data['entry_type'] === 'redeem') {
            $delta = -abs($delta);
            if (abs($delta) < (int) $program->min_redeem_points) {
                return ApiResponse::error(
                    "Minimum redeem is {$program->min_redeem_points} points.",
                    'MIN_REDEEM',
                    422
                );
            }
            if ($member->points_balance + $delta < 0) {
                return ApiResponse::error('Insufficient points balance.', 'INSUFFICIENT_POINTS', 422);
            }
        } elseif ($data['entry_type'] === 'adjust') {
            // signed via optional negative? keep positive and use reason; allow negative with sign in request
            if ($request->boolean('debit')) {
                $delta = -abs($delta);
                if ($member->points_balance + $delta < 0) {
                    return ApiResponse::error('Insufficient points balance.', 'INSUFFICIENT_POINTS', 422);
                }
            }
        } else {
            $delta = abs($delta);
        }

        $member = DB::transaction(function () use ($member, $data, $delta, $tenantId) {
            $balance = (int) $member->points_balance + $delta;
            $member->points_balance = $balance;
            if ($delta > 0) {
                $member->lifetime_earned = (int) $member->lifetime_earned + $delta;
            } elseif ($data['entry_type'] === 'redeem') {
                $member->lifetime_redeemed = (int) $member->lifetime_redeemed + abs($delta);
            }
            $member->loyalty_tier_id = $this->resolveTierId($tenantId, $balance) ?: $member->loyalty_tier_id;
            $member->save();

            LoyaltyPointEntry::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenantId,
                'loyalty_member_id' => $member->id,
                'entry_type' => $data['entry_type'],
                'points' => $delta,
                'balance_after' => $balance,
                'reason' => $data['reason'] ?? null,
            ]);

            return $member;
        });

        $member->load([
            'customer' => fn ($q) => $q->withoutGlobalScopes(),
            'tier' => fn ($q) => $q->withoutGlobalScopes(),
        ]);

        return ApiResponse::success($this->transformMember($member));
    }

    public function destroyMember(string $uuid, TenantContext $ctx): JsonResponse
    {
        $member = $this->findMember($uuid, (int) $ctx->id());
        if (! $member) {
            return ApiResponse::error('Loyalty member not found.', 'NOT_FOUND', 404);
        }
        if ((int) $member->points_balance > 0 && $member->status === 'active') {
            return ApiResponse::error(
                'Close or redeem remaining points before deleting an active member with a balance.',
                'HAS_BALANCE',
                422
            );
        }

        $member->delete();

        return ApiResponse::success(['deleted' => true]);
    }

    protected function ensureProgram(int $tenantId): LoyaltyProgram
    {
        $program = LoyaltyProgram::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->first();

        if ($program) {
            return $program;
        }

        $created = LoyaltyProgram::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'name' => 'Garage Rewards',
            'is_active' => true,
            'earn_spend_amount' => 100,
            'earn_points' => 1,
            'point_value' => 1,
            'min_redeem_points' => 100,
            'welcome_bonus_points' => 50,
            'points_expiry_days' => null,
        ]);

        $defaults = [
            ['code' => 'BRONZE', 'name' => 'Bronze', 'min_points' => 0, 'earn_multiplier' => 1, 'sort_order' => 1],
            ['code' => 'SILVER', 'name' => 'Silver', 'min_points' => 500, 'earn_multiplier' => 1.25, 'sort_order' => 2],
            ['code' => 'GOLD', 'name' => 'Gold', 'min_points' => 1500, 'earn_multiplier' => 1.5, 'sort_order' => 3],
        ];
        foreach ($defaults as $row) {
            LoyaltyTier::query()->withoutGlobalScopes()->firstOrCreate(
                [
                    'tenant_id' => $tenantId,
                    'code' => $row['code'],
                ],
                [
                    'uuid' => (string) Str::uuid(),
                    'name' => $row['name'],
                    'min_points' => $row['min_points'],
                    'earn_multiplier' => $row['earn_multiplier'],
                    'sort_order' => $row['sort_order'],
                    'is_active' => true,
                    'benefits' => null,
                ]
            );
        }

        return $created;
    }

    protected function resolveTierId(int $tenantId, int $points): ?int
    {
        return LoyaltyTier::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->where('min_points', '<=', $points)
            ->orderByDesc('min_points')
            ->value('id');
    }

    protected function findMember(string $uuid, int $tenantId): ?LoyaltyMember
    {
        return LoyaltyMember::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->with([
                'customer' => fn ($q) => $q->withoutGlobalScopes(),
                'tier' => fn ($q) => $q->withoutGlobalScopes(),
            ])
            ->first();
    }

    protected function defaultBranchId(int $tenantId): int
    {
        $id = Branch::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->orderBy('id')
            ->value('id');

        return (int) ($id ?: 1);
    }

    protected function transformProgram(LoyaltyProgram $p): array
    {
        return [
            'uuid' => $p->uuid,
            'name' => $p->name,
            'is_active' => (bool) $p->is_active,
            'earn_spend_amount' => (float) $p->earn_spend_amount,
            'earn_points' => (int) $p->earn_points,
            'point_value' => (float) $p->point_value,
            'min_redeem_points' => (int) $p->min_redeem_points,
            'welcome_bonus_points' => (int) $p->welcome_bonus_points,
            'points_expiry_days' => $p->points_expiry_days,
            'terms' => $p->terms,
            'notes' => $p->notes,
        ];
    }

    protected function transformTier(LoyaltyTier $t): array
    {
        return [
            'uuid' => $t->uuid,
            'code' => $t->code,
            'name' => $t->name,
            'min_points' => (int) $t->min_points,
            'earn_multiplier' => (float) $t->earn_multiplier,
            'benefits' => $t->benefits,
            'sort_order' => (int) $t->sort_order,
            'is_active' => (bool) $t->is_active,
            'members_count' => (int) ($t->members_count ?? 0),
        ];
    }

    protected function transformMember(LoyaltyMember $m): array
    {
        return [
            'uuid' => $m->uuid,
            'member_code' => $m->member_code,
            'status' => $m->status,
            'points_balance' => (int) $m->points_balance,
            'lifetime_earned' => (int) $m->lifetime_earned,
            'lifetime_redeemed' => (int) $m->lifetime_redeemed,
            'enrolled_on' => $m->enrolled_on?->toDateString(),
            'notes' => $m->notes,
            'customer' => $m->customer ? [
                'uuid' => $m->customer->uuid,
                'display_name' => $m->customer->display_name,
                'phone' => $m->customer->phone,
                'email' => $m->customer->email,
            ] : null,
            'tier' => $m->tier ? [
                'uuid' => $m->tier->uuid,
                'code' => $m->tier->code,
                'name' => $m->tier->name,
            ] : null,
        ];
    }
}
