<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Billing\Models\SubscriptionCoupon;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Models\Plan;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class SubscriptionCouponController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $status = $request->query('status');
        $type = $request->query('discount_type');
        $search = $request->query('q');

        $query = SubscriptionCoupon::query()->orderByDesc('created_at')->orderByDesc('id');

        if (is_string($type) && $type !== '') {
            $query->where('discount_type', $type);
        }

        if (is_string($search) && trim($search) !== '') {
            $term = '%'.trim($search).'%';
            $query->where(function ($q) use ($term) {
                $q->where('code', 'like', $term)
                    ->orWhere('name', 'like', $term)
                    ->orWhere('description', 'like', $term);
            });
        }

        $all = $query->get();

        if (is_string($status) && $status !== '') {
            $all = $all->filter(fn (SubscriptionCoupon $c) => $c->effectiveStatus() === $status)->values();
        }

        $perPage = min((int) $request->query('per_page', 10), 100);
        $page = max(1, (int) $request->query('page', 1));
        $total = $all->count();
        $lastPage = max(1, (int) ceil($total / $perPage));
        $page = min($page, $lastPage);
        $slice = $all->slice(($page - 1) * $perPage, $perPage)->values();

        $catalog = SubscriptionCoupon::query()->get();
        $summary = [
            'total' => $catalog->count(),
            'active' => $catalog->filter(fn (SubscriptionCoupon $c) => $c->effectiveStatus() === 'active')->count(),
            'scheduled' => $catalog->filter(fn (SubscriptionCoupon $c) => $c->effectiveStatus() === 'scheduled')->count(),
            'expired' => $catalog->filter(fn (SubscriptionCoupon $c) => $c->effectiveStatus() === 'expired')->count(),
            'exhausted' => $catalog->filter(fn (SubscriptionCoupon $c) => $c->effectiveStatus() === 'exhausted')->count(),
            'inactive' => $catalog->filter(fn (SubscriptionCoupon $c) => $c->effectiveStatus() === 'inactive')->count(),
            'redemptions' => (int) $catalog->sum('times_redeemed'),
        ];

        $plans = Plan::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['uuid', 'code', 'name'])
            ->map(fn (Plan $p) => [
                'uuid' => $p->uuid,
                'code' => $p->code,
                'name' => $p->name,
            ])
            ->values()
            ->all();

        return ApiResponse::success(
            [
                'summary' => $summary,
                'plans' => $plans,
                'coupons' => $slice->map(fn (SubscriptionCoupon $c) => $this->transform($c))->values(),
                'generated_at' => now()->toIso8601String(),
            ],
            [
                'current_page' => $page,
                'last_page' => $lastPage,
                'total' => $total,
                'per_page' => $perPage,
            ]
        );
    }

    public function show(string $uuid): JsonResponse
    {
        $coupon = SubscriptionCoupon::query()->where('uuid', $uuid)->firstOrFail();

        return ApiResponse::success($this->transform($coupon));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $coupon = SubscriptionCoupon::query()->create([
            'uuid' => (string) Str::uuid(),
            ...$this->payloadFromValidated($data),
            'times_redeemed' => 0,
        ]);

        return ApiResponse::success($this->transform($coupon), status: 201);
    }

    public function update(Request $request, string $uuid): JsonResponse
    {
        $coupon = SubscriptionCoupon::query()->where('uuid', $uuid)->firstOrFail();
        $data = $this->validated($request, $coupon);
        $coupon->fill($this->payloadFromValidated($data));
        $coupon->save();

        return ApiResponse::success($this->transform($coupon->fresh()));
    }

    public function destroy(string $uuid): JsonResponse
    {
        $coupon = SubscriptionCoupon::query()->where('uuid', $uuid)->firstOrFail();
        $coupon->delete();

        return ApiResponse::success(['uuid' => $uuid, 'deleted' => true]);
    }

    public function toggle(string $uuid): JsonResponse
    {
        $coupon = SubscriptionCoupon::query()->where('uuid', $uuid)->firstOrFail();
        $coupon->is_active = ! $coupon->is_active;
        $coupon->save();

        return ApiResponse::success($this->transform($coupon->fresh()));
    }

    public function preview(Request $request): JsonResponse
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:40'],
            'amount' => ['required', 'numeric', 'min:0'],
            'plan_code' => ['nullable', 'string', 'max:50'],
        ]);

        $coupon = SubscriptionCoupon::query()
            ->whereRaw('UPPER(code) = ?', [strtoupper(trim($data['code']))])
            ->first();

        if (! $coupon) {
            throw ValidationException::withMessages(['code' => ['Coupon code not found.']]);
        }

        $amount = round((float) $data['amount'], 2);
        $planCode = isset($data['plan_code']) ? strtolower(trim($data['plan_code'])) : null;
        $status = $coupon->effectiveStatus();
        $planCodes = collect($coupon->plan_codes ?? [])->map(fn ($c) => strtolower((string) $c))->filter()->values();

        $eligible = $status === 'active';
        $reason = null;

        if ($status !== 'active') {
            $eligible = false;
            $reason = "Coupon is {$status}.";
        } elseif ($planCodes->isNotEmpty() && $planCode && ! $planCodes->contains($planCode)) {
            $eligible = false;
            $reason = 'Coupon does not apply to this plan.';
        } elseif ($coupon->min_amount !== null && $amount < (float) $coupon->min_amount) {
            $eligible = false;
            $reason = 'Amount is below the coupon minimum.';
        }

        $discount = $eligible ? $coupon->calculateDiscount($amount) : 0.0;

        return ApiResponse::success([
            'eligible' => $eligible,
            'reason' => $reason,
            'discount' => $discount,
            'amount_after' => round(max(0, $amount - $discount), 2),
            'coupon' => $this->transform($coupon),
        ]);
    }

    protected function validated(Request $request, ?SubscriptionCoupon $existing = null): array
    {
        $codeRule = Rule::unique('subscription_coupons', 'code')->whereNull('deleted_at');
        if ($existing) {
            $codeRule = $codeRule->ignore($existing->id);
        }

        $data = $request->validate([
            'code' => ['required', 'string', 'max:40', 'regex:/^[A-Za-z0-9_-]+$/', $codeRule],
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'discount_type' => ['required', Rule::in([SubscriptionCoupon::TYPE_PERCENT, SubscriptionCoupon::TYPE_FIXED])],
            'discount_value' => ['required', 'numeric', 'min:0.01'],
            'currency_code' => ['nullable', 'string', 'size:3'],
            'max_redemptions' => ['nullable', 'integer', 'min:1'],
            'min_amount' => ['nullable', 'numeric', 'min:0'],
            'plan_codes' => ['nullable', 'array'],
            'plan_codes.*' => ['string', 'max:50', 'exists:plans,code'],
            'is_active' => ['sometimes', 'boolean'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date', 'after_or_equal:starts_at'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        if ($data['discount_type'] === SubscriptionCoupon::TYPE_PERCENT && (float) $data['discount_value'] > 100) {
            throw ValidationException::withMessages([
                'discount_value' => ['Percent discount cannot exceed 100.'],
            ]);
        }

        return $data;
    }

    protected function payloadFromValidated(array $data): array
    {
        $planCodes = collect($data['plan_codes'] ?? [])
            ->map(fn ($c) => strtolower(trim((string) $c)))
            ->filter()
            ->unique()
            ->values()
            ->all();

        return [
            'code' => strtoupper(trim($data['code'])),
            'name' => trim($data['name']),
            'description' => $data['description'] ?? null,
            'discount_type' => $data['discount_type'],
            'discount_value' => round((float) $data['discount_value'], 2),
            'currency_code' => strtoupper((string) ($data['currency_code'] ?? 'INR')),
            'max_redemptions' => $data['max_redemptions'] ?? null,
            'min_amount' => isset($data['min_amount']) ? round((float) $data['min_amount'], 2) : null,
            'plan_codes' => $planCodes === [] ? null : $planCodes,
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : true,
            'starts_at' => $data['starts_at'] ?? null,
            'ends_at' => $data['ends_at'] ?? null,
            'notes' => $data['notes'] ?? null,
        ];
    }

    protected function transform(SubscriptionCoupon $coupon): array
    {
        $status = $coupon->effectiveStatus();

        return [
            'uuid' => $coupon->uuid,
            'code' => $coupon->code,
            'name' => $coupon->name,
            'description' => $coupon->description,
            'discount_type' => $coupon->discount_type,
            'discount_value' => (float) $coupon->discount_value,
            'currency' => strtoupper((string) ($coupon->currency_code ?: 'INR')),
            'max_redemptions' => $coupon->max_redemptions,
            'times_redeemed' => (int) $coupon->times_redeemed,
            'remaining_redemptions' => $coupon->max_redemptions === null
                ? null
                : max(0, $coupon->max_redemptions - (int) $coupon->times_redeemed),
            'min_amount' => $coupon->min_amount !== null ? (float) $coupon->min_amount : null,
            'plan_codes' => $coupon->plan_codes ?? [],
            'applies_to_all_plans' => empty($coupon->plan_codes),
            'is_active' => (bool) $coupon->is_active,
            'status' => $status,
            'is_redeemable' => $status === 'active',
            'starts_at' => optional($coupon->starts_at)?->toIso8601String(),
            'ends_at' => optional($coupon->ends_at)?->toIso8601String(),
            'notes' => $coupon->notes,
            'created_at' => optional($coupon->created_at)?->toIso8601String(),
            'updated_at' => optional($coupon->updated_at)?->toIso8601String(),
        ];
    }
}
