<?php

namespace App\Http\Controllers\Api\V1\Staff\Marketing;

use App\Domain\Marketing\Models\MarketingPromotion;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class MarketingPromotionController extends Controller
{
    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $promoType = is_string($request->query('promo_type')) ? trim($request->query('promo_type')) : '';
        $channel = is_string($request->query('channel')) ? trim($request->query('channel')) : '';
        $featured = $request->query('featured');
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';

        $query = MarketingPromotion::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->orderByDesc('featured')
            ->orderByDesc('priority')
            ->orderByDesc('starts_at')
            ->orderByDesc('id');

        if ($promoType !== '' && in_array($promoType, MarketingPromotion::TYPES, true)) {
            $query->where('promo_type', $promoType);
        }

        if ($channel !== '' && in_array($channel, MarketingPromotion::CHANNELS, true)) {
            $query->where('channel', $channel);
        }

        if ($featured === '1' || $featured === 'true') {
            $query->where('featured', true);
        } elseif ($featured === '0' || $featured === 'false') {
            $query->where('featured', false);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($term) {
                $q->where('code', 'like', $term)
                    ->orWhere('title', 'like', $term)
                    ->orWhere('headline', 'like', $term)
                    ->orWhere('description', 'like', $term)
                    ->orWhere('badge_label', 'like', $term)
                    ->orWhere('notes', 'like', $term);
            });
        }

        $all = $query->get();
        if ($status !== '') {
            $all = $all->filter(fn (MarketingPromotion $p) => $p->effectiveStatus() === $status)->values();
        }

        $perPage = min(max((int) $request->query('per_page', 10), 1), 100);
        $page = max((int) $request->query('page', 1), 1);
        $total = $all->count();
        $lastPage = max((int) ceil($total / $perPage), 1);
        $page = min($page, $lastPage);
        $slice = $all->slice(($page - 1) * $perPage, $perPage)->values();

        $catalog = MarketingPromotion::query()->withoutGlobalScopes()->where('tenant_id', $tenantId)->get();
        $summary = [
            'total' => $catalog->count(),
            'active' => $catalog->filter(fn (MarketingPromotion $p) => $p->effectiveStatus() === 'active')->count(),
            'scheduled' => $catalog->filter(fn (MarketingPromotion $p) => $p->effectiveStatus() === 'scheduled')->count(),
            'expired' => $catalog->filter(fn (MarketingPromotion $p) => $p->effectiveStatus() === 'expired')->count(),
            'inactive' => $catalog->filter(fn (MarketingPromotion $p) => $p->effectiveStatus() === 'inactive')->count(),
            'featured' => $catalog->where('featured', true)->count(),
            'conversions' => (int) $catalog->sum('conversions'),
        ];

        return ApiResponse::success(
            $slice->map(fn (MarketingPromotion $p) => $this->transform($p))->values(),
            [
                'current_page' => $page,
                'last_page' => $lastPage,
                'total' => $total,
                'per_page' => $perPage,
                'summary' => $summary,
                'filters' => [
                    'status' => $status !== '' ? $status : null,
                    'promo_type' => $promoType !== '' ? $promoType : null,
                    'channel' => $channel !== '' ? $channel : null,
                    'featured' => in_array($featured, ['0', '1', 'true', 'false'], true) ? $featured : null,
                    'q' => $search !== '' ? $search : null,
                ],
            ]
        );
    }

    public function show(string $uuid, TenantContext $ctx): JsonResponse
    {
        $promo = $this->find($uuid, (int) $ctx->id());
        if (! $promo) {
            return ApiResponse::error('Promotion not found.', 'NOT_FOUND', 404);
        }

        return ApiResponse::success($this->transform($promo));
    }

    public function store(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $data = $this->validated($request, $tenantId);
        $payload = $this->payloadFromValidated($data);

        $promo = MarketingPromotion::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            ...$payload,
            'impressions' => 0,
            'conversions' => 0,
        ]);

        return ApiResponse::success($this->transform($promo), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $promo = $this->find($uuid, $tenantId);
        if (! $promo) {
            return ApiResponse::error('Promotion not found.', 'NOT_FOUND', 404);
        }

        $data = $this->validated($request, $tenantId, $promo);
        $promo->fill($this->payloadFromValidated($data));
        $promo->save();

        return ApiResponse::success($this->transform($promo->fresh()));
    }

    public function destroy(string $uuid, TenantContext $ctx): JsonResponse
    {
        $promo = $this->find($uuid, (int) $ctx->id());
        if (! $promo) {
            return ApiResponse::error('Promotion not found.', 'NOT_FOUND', 404);
        }

        if ($promo->effectiveStatus() === 'active' && $promo->featured) {
            return ApiResponse::error(
                'Cannot delete a featured active promotion. Unfeature or deactivate it first.',
                'FEATURED_ACTIVE',
                422
            );
        }

        $promo->delete();

        return ApiResponse::success(['deleted' => true]);
    }

    public function toggle(string $uuid, TenantContext $ctx): JsonResponse
    {
        $promo = $this->find($uuid, (int) $ctx->id());
        if (! $promo) {
            return ApiResponse::error('Promotion not found.', 'NOT_FOUND', 404);
        }

        $promo->is_active = ! $promo->is_active;
        $promo->save();

        return ApiResponse::success($this->transform($promo->fresh()));
    }

    public function feature(string $uuid, TenantContext $ctx): JsonResponse
    {
        $promo = $this->find($uuid, (int) $ctx->id());
        if (! $promo) {
            return ApiResponse::error('Promotion not found.', 'NOT_FOUND', 404);
        }

        $promo->featured = ! $promo->featured;
        $promo->save();

        return ApiResponse::success($this->transform($promo->fresh()));
    }

    public function recordConversion(string $uuid, TenantContext $ctx): JsonResponse
    {
        $promo = $this->find($uuid, (int) $ctx->id());
        if (! $promo) {
            return ApiResponse::error('Promotion not found.', 'NOT_FOUND', 404);
        }

        $promo->conversions = (int) $promo->conversions + 1;
        $promo->impressions = (int) $promo->impressions + 1;
        $promo->save();

        return ApiResponse::success($this->transform($promo->fresh()));
    }

    protected function find(string $uuid, int $tenantId): ?MarketingPromotion
    {
        return MarketingPromotion::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->first();
    }

    protected function validated(Request $request, int $tenantId, ?MarketingPromotion $existing = null): array
    {
        $codeRule = Rule::unique('marketing_promotions', 'code')
            ->where(fn ($q) => $q->where('tenant_id', $tenantId)->whereNull('deleted_at'));
        if ($existing) {
            $codeRule = $codeRule->ignore($existing->id);
        }

        $data = $request->validate([
            'code' => ['required', 'string', 'max:40', 'regex:/^[A-Za-z0-9_-]+$/', $codeRule],
            'title' => ['required', 'string', 'max:160'],
            'headline' => ['nullable', 'string', 'max:200'],
            'description' => ['nullable', 'string', 'max:1000'],
            'promo_type' => ['required', Rule::in(MarketingPromotion::TYPES)],
            'discount_type' => ['required', Rule::in(MarketingPromotion::DISCOUNT_TYPES)],
            'discount_value' => ['nullable', 'numeric', 'min:0'],
            'channel' => ['required', Rule::in(MarketingPromotion::CHANNELS)],
            'priority' => ['nullable', 'integer', 'min:0', 'max:1000'],
            'badge_label' => ['nullable', 'string', 'max:60'],
            'is_active' => ['sometimes', 'boolean'],
            'featured' => ['sometimes', 'boolean'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date', 'after_or_equal:starts_at'],
            'terms' => ['nullable', 'string', 'max:5000'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        if ($data['discount_type'] === 'none') {
            $data['discount_value'] = null;
        } elseif (! isset($data['discount_value']) || $data['discount_value'] === null || $data['discount_value'] === '') {
            throw ValidationException::withMessages([
                'discount_value' => ['Discount value is required for percent or fixed offers.'],
            ]);
        } elseif ($data['discount_type'] === 'percent' && (float) $data['discount_value'] > 100) {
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
            'title' => trim($data['title']),
            'headline' => isset($data['headline']) ? (trim((string) $data['headline']) ?: null) : null,
            'description' => isset($data['description']) ? (trim((string) $data['description']) ?: null) : null,
            'promo_type' => $data['promo_type'],
            'discount_type' => $data['discount_type'],
            'discount_value' => $data['discount_type'] === 'none' || ! isset($data['discount_value'])
                ? null
                : round((float) $data['discount_value'], 2),
            'channel' => $data['channel'],
            'priority' => (int) ($data['priority'] ?? 0),
            'badge_label' => isset($data['badge_label']) ? (trim((string) $data['badge_label']) ?: null) : null,
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : true,
            'featured' => array_key_exists('featured', $data) ? (bool) $data['featured'] : false,
            'starts_at' => $data['starts_at'] ?? null,
            'ends_at' => $data['ends_at'] ?? null,
            'terms' => isset($data['terms']) ? (trim((string) $data['terms']) ?: null) : null,
            'notes' => isset($data['notes']) ? (trim((string) $data['notes']) ?: null) : null,
        ];
    }

    protected function transform(MarketingPromotion $promo): array
    {
        $status = $promo->effectiveStatus();

        return [
            'uuid' => $promo->uuid,
            'code' => $promo->code,
            'title' => $promo->title,
            'headline' => $promo->headline,
            'description' => $promo->description,
            'promo_type' => $promo->promo_type,
            'discount_type' => $promo->discount_type,
            'discount_value' => $promo->discount_value !== null ? (float) $promo->discount_value : null,
            'channel' => $promo->channel,
            'priority' => (int) $promo->priority,
            'badge_label' => $promo->badge_label,
            'is_active' => (bool) $promo->is_active,
            'featured' => (bool) $promo->featured,
            'status' => $status,
            'is_live' => $status === 'active',
            'starts_at' => optional($promo->starts_at)?->toIso8601String(),
            'ends_at' => optional($promo->ends_at)?->toIso8601String(),
            'terms' => $promo->terms,
            'notes' => $promo->notes,
            'impressions' => (int) $promo->impressions,
            'conversions' => (int) $promo->conversions,
            'created_at' => optional($promo->created_at)?->toIso8601String(),
            'updated_at' => optional($promo->updated_at)?->toIso8601String(),
        ];
    }
}
