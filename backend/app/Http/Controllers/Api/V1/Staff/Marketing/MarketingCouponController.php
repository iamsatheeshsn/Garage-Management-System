<?php

namespace App\Http\Controllers\Api\V1\Staff\Marketing;

use App\Domain\Marketing\Models\MarketingCoupon;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class MarketingCouponController extends Controller
{
    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $discountType = is_string($request->query('discount_type')) ? trim($request->query('discount_type')) : '';
        $appliesTo = is_string($request->query('applies_to')) ? trim($request->query('applies_to')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';

        $query = MarketingCoupon::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if ($discountType !== '' && in_array($discountType, [MarketingCoupon::TYPE_PERCENT, MarketingCoupon::TYPE_FIXED], true)) {
            $query->where('discount_type', $discountType);
        }

        if ($appliesTo !== '' && in_array($appliesTo, MarketingCoupon::APPLIES, true)) {
            $query->where('applies_to', $appliesTo);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($term) {
                $q->where('code', 'like', $term)
                    ->orWhere('name', 'like', $term)
                    ->orWhere('description', 'like', $term)
                    ->orWhere('notes', 'like', $term);
            });
        }

        $all = $query->get();
        if ($status !== '') {
            $all = $all->filter(fn (MarketingCoupon $c) => $c->effectiveStatus() === $status)->values();
        }

        $perPage = min(max((int) $request->query('per_page', 10), 1), 100);
        $page = max((int) $request->query('page', 1), 1);
        $total = $all->count();
        $lastPage = max((int) ceil($total / $perPage), 1);
        $page = min($page, $lastPage);
        $slice = $all->slice(($page - 1) * $perPage, $perPage)->values();

        $catalog = MarketingCoupon::query()->withoutGlobalScopes()->where('tenant_id', $tenantId)->get();
        $summary = [
            'total' => $catalog->count(),
            'active' => $catalog->filter(fn (MarketingCoupon $c) => $c->effectiveStatus() === 'active')->count(),
            'scheduled' => $catalog->filter(fn (MarketingCoupon $c) => $c->effectiveStatus() === 'scheduled')->count(),
            'expired' => $catalog->filter(fn (MarketingCoupon $c) => $c->effectiveStatus() === 'expired')->count(),
            'exhausted' => $catalog->filter(fn (MarketingCoupon $c) => $c->effectiveStatus() === 'exhausted')->count(),
            'inactive' => $catalog->filter(fn (MarketingCoupon $c) => $c->effectiveStatus() === 'inactive')->count(),
            'redemptions' => (int) $catalog->sum('times_redeemed'),
        ];

        return ApiResponse::success(
            $slice->map(fn (MarketingCoupon $c) => $this->transform($c))->values(),
            [
                'current_page' => $page,
                'last_page' => $lastPage,
                'total' => $total,
                'per_page' => $perPage,
                'summary' => $summary,
                'filters' => [
                    'status' => $status !== '' ? $status : null,
                    'discount_type' => $discountType !== '' ? $discountType : null,
                    'applies_to' => $appliesTo !== '' ? $appliesTo : null,
                    'q' => $search !== '' ? $search : null,
                ],
            ]
        );
    }

    public function show(string $uuid, TenantContext $ctx): JsonResponse
    {
        $coupon = $this->find($uuid, (int) $ctx->id());
        if (! $coupon) {
            return ApiResponse::error('Coupon not found.', 'NOT_FOUND', 404);
        }

        return ApiResponse::success($this->transform($coupon));
    }

    public function store(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $data = $this->validated($request, $tenantId);
        $payload = $this->payloadFromValidated($data);

        $coupon = MarketingCoupon::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            ...$payload,
            'times_redeemed' => 0,
        ]);

        return ApiResponse::success($this->transform($coupon), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $coupon = $this->find($uuid, $tenantId);
        if (! $coupon) {
            return ApiResponse::error('Coupon not found.', 'NOT_FOUND', 404);
        }

        $data = $this->validated($request, $tenantId, $coupon);
        $coupon->fill($this->payloadFromValidated($data));
        $coupon->save();

        return ApiResponse::success($this->transform($coupon->fresh()));
    }

    public function destroy(string $uuid, TenantContext $ctx): JsonResponse
    {
        $coupon = $this->find($uuid, (int) $ctx->id());
        if (! $coupon) {
            return ApiResponse::error('Coupon not found.', 'NOT_FOUND', 404);
        }

        if ((int) $coupon->times_redeemed > 0) {
            return ApiResponse::error(
                'Cannot delete a coupon that has been redeemed. Deactivate it instead.',
                'HAS_REDEMPTIONS',
                422
            );
        }

        $coupon->delete();

        return ApiResponse::success(['deleted' => true]);
    }

    public function toggle(string $uuid, TenantContext $ctx): JsonResponse
    {
        $coupon = $this->find($uuid, (int) $ctx->id());
        if (! $coupon) {
            return ApiResponse::error('Coupon not found.', 'NOT_FOUND', 404);
        }

        $coupon->is_active = ! $coupon->is_active;
        $coupon->save();

        return ApiResponse::success($this->transform($coupon->fresh()));
    }

    public function preview(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $data = $request->validate([
            'code' => ['required', 'string', 'max:40'],
            'amount' => ['required', 'numeric', 'min:0'],
            'applies_to' => ['nullable', Rule::in(MarketingCoupon::APPLIES)],
        ]);

        $coupon = MarketingCoupon::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('code', strtoupper(trim($data['code'])))
            ->first();

        if (! $coupon) {
            throw ValidationException::withMessages(['code' => ['Coupon code not found.']]);
        }

        $amount = (float) $data['amount'];
        $status = $coupon->effectiveStatus();
        $scope = $data['applies_to'] ?? 'all';
        $eligible = $status === 'active';
        $reason = null;

        if (! $eligible) {
            $reason = "Coupon is {$status}.";
        } elseif ($coupon->applies_to !== 'all' && $scope !== 'all' && $coupon->applies_to !== $scope) {
            $eligible = false;
            $reason = 'Coupon does not apply to this charge type.';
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

    protected function find(string $uuid, int $tenantId): ?MarketingCoupon
    {
        return MarketingCoupon::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->first();
    }

    protected function validated(Request $request, int $tenantId, ?MarketingCoupon $existing = null): array
    {
        $codeRule = Rule::unique('marketing_coupons', 'code')
            ->where(fn ($q) => $q->where('tenant_id', $tenantId)->whereNull('deleted_at'));
        if ($existing) {
            $codeRule = $codeRule->ignore($existing->id);
        }

        $data = $request->validate([
            'code' => ['required', 'string', 'max:40', 'regex:/^[A-Za-z0-9_-]+$/', $codeRule],
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'discount_type' => ['required', Rule::in([MarketingCoupon::TYPE_PERCENT, MarketingCoupon::TYPE_FIXED])],
            'discount_value' => ['required', 'numeric', 'min:0.01'],
            'currency_code' => ['nullable', 'string', 'size:3'],
            'max_redemptions' => ['nullable', 'integer', 'min:1'],
            'min_amount' => ['nullable', 'numeric', 'min:0'],
            'applies_to' => ['sometimes', Rule::in(MarketingCoupon::APPLIES)],
            'is_active' => ['sometimes', 'boolean'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date', 'after_or_equal:starts_at'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        if ($data['discount_type'] === MarketingCoupon::TYPE_PERCENT && (float) $data['discount_value'] > 100) {
            throw ValidationException::withMessages([
                'discount_value' => ['Percent discount cannot exceed 100.'],
            ]);
        }

        return $data;
    }

    protected function payloadFromValidated(array $data): array
    {
        return [
            'code' => strtoupper(trim($data['code'])),
            'name' => trim($data['name']),
            'description' => isset($data['description']) ? (trim((string) $data['description']) ?: null) : null,
            'discount_type' => $data['discount_type'],
            'discount_value' => round((float) $data['discount_value'], 2),
            'currency_code' => strtoupper((string) ($data['currency_code'] ?? 'INR')),
            'max_redemptions' => $data['max_redemptions'] ?? null,
            'min_amount' => isset($data['min_amount']) ? round((float) $data['min_amount'], 2) : null,
            'applies_to' => $data['applies_to'] ?? 'all',
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : true,
            'starts_at' => $data['starts_at'] ?? null,
            'ends_at' => $data['ends_at'] ?? null,
            'notes' => isset($data['notes']) ? (trim((string) $data['notes']) ?: null) : null,
        ];
    }

    protected function transform(MarketingCoupon $coupon): array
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
            'applies_to' => $coupon->applies_to ?: 'all',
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
