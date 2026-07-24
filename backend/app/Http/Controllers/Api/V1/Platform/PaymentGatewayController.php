<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Integrations\Models\PaymentGateway;
use App\Domain\Shared\Support\ApiResponse;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class PaymentGatewayController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $status = $request->query('status');
        $driver = $request->query('driver');
        $mode = $request->query('mode');
        $search = $request->query('q');

        $query = PaymentGateway::query()->orderByDesc('is_default')->orderBy('name');

        if ($status === 'active') {
            $query->where('is_active', true);
        } elseif ($status === 'inactive') {
            $query->where('is_active', false);
        }

        if (is_string($driver) && $driver !== '') {
            $query->where('driver', $driver);
        }

        if (is_string($mode) && $mode !== '') {
            $query->where('mode', $mode);
        }

        if (is_string($search) && trim($search) !== '') {
            $term = '%'.trim($search).'%';
            $query->where(function ($q) use ($term) {
                $q->where('code', 'like', $term)
                    ->orWhere('name', 'like', $term)
                    ->orWhere('merchant_id', 'like', $term)
                    ->orWhere('public_key', 'like', $term)
                    ->orWhere('currency_code', 'like', $term)
                    ->orWhere('description', 'like', $term);
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $all = PaymentGateway::query();
        $summary = [
            'total' => (clone $all)->count(),
            'active' => (clone $all)->where('is_active', true)->count(),
            'inactive' => (clone $all)->where('is_active', false)->count(),
            'defaults' => (clone $all)->where('is_default', true)->where('is_active', true)->count(),
            'live' => (clone $all)->where('mode', 'live')->where('is_active', true)->count(),
            'tested_ok' => (clone $all)->where('last_test_status', 'passed')->count(),
            'tested_failed' => (clone $all)->where('last_test_status', 'failed')->count(),
        ];

        return ApiResponse::success(
            [
                'summary' => $summary,
                'drivers' => PaymentGateway::DRIVERS,
                'modes' => PaymentGateway::MODES,
                'gateways' => $items->getCollection()->map(fn (PaymentGateway $g) => $this->transform($g))->values(),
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

    public function show(string $uuid): JsonResponse
    {
        $gateway = PaymentGateway::query()->where('uuid', $uuid)->firstOrFail();

        return ApiResponse::success($this->transform($gateway));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $gateway = DB::transaction(function () use ($data) {
            $payload = $this->payloadFromValidated($data);
            if ($payload['is_default']) {
                PaymentGateway::query()->where('is_default', true)->update(['is_default' => false]);
            }

            return PaymentGateway::query()->create([
                'uuid' => (string) Str::uuid(),
                ...$payload,
                'last_test_status' => 'untested',
            ]);
        });

        return ApiResponse::success($this->transform($gateway), status: 201);
    }

    public function update(Request $request, string $uuid): JsonResponse
    {
        $gateway = PaymentGateway::query()->where('uuid', $uuid)->firstOrFail();
        $data = $this->validated($request, $gateway);

        DB::transaction(function () use ($gateway, $data) {
            $payload = $this->payloadFromValidated($data, $gateway);
            if ($payload['is_default']) {
                PaymentGateway::query()
                    ->where('is_default', true)
                    ->where('id', '!=', $gateway->id)
                    ->update(['is_default' => false]);
            }
            $gateway->fill($payload)->save();
        });

        return ApiResponse::success($this->transform($gateway->fresh()));
    }

    public function destroy(string $uuid): JsonResponse
    {
        $gateway = PaymentGateway::query()->where('uuid', $uuid)->firstOrFail();
        $gateway->delete();

        return ApiResponse::success(['uuid' => $uuid, 'deleted' => true]);
    }

    public function toggle(string $uuid): JsonResponse
    {
        $gateway = PaymentGateway::query()->where('uuid', $uuid)->firstOrFail();
        $gateway->is_active = ! $gateway->is_active;
        if (! $gateway->is_active) {
            $gateway->is_default = false;
        }
        $gateway->save();

        return ApiResponse::success($this->transform($gateway->fresh()));
    }

    public function setDefault(string $uuid): JsonResponse
    {
        $gateway = PaymentGateway::query()->where('uuid', $uuid)->firstOrFail();
        if (! $gateway->is_active) {
            throw ValidationException::withMessages([
                'status' => ['Activate the gateway before setting it as default.'],
            ]);
        }

        DB::transaction(function () use ($gateway) {
            PaymentGateway::query()->where('is_default', true)->update(['is_default' => false]);
            $gateway->is_default = true;
            $gateway->save();
        });

        return ApiResponse::success($this->transform($gateway->fresh()));
    }

    public function test(Request $request, string $uuid): JsonResponse
    {
        $data = $request->validate([
            'amount' => ['nullable', 'numeric', 'min:0.01', 'max:999999'],
        ]);

        $gateway = PaymentGateway::query()->where('uuid', $uuid)->firstOrFail();
        $result = $this->runConnectionCheck($gateway, isset($data['amount']) ? (float) $data['amount'] : null);

        $gateway->last_test_status = $result['ok'] ? 'passed' : 'failed';
        $gateway->last_test_message = $result['message'];
        $gateway->last_tested_at = now();
        $gateway->save();

        return ApiResponse::success([
            'ok' => $result['ok'],
            'message' => $result['message'],
            'gateway' => $this->transform($gateway->fresh()),
        ]);
    }

    /**
     * @return array{ok: bool, message: string}
     */
    protected function runConnectionCheck(PaymentGateway $gateway, ?float $amount): array
    {
        if (! in_array($gateway->mode, PaymentGateway::MODES, true)) {
            return ['ok' => false, 'message' => 'Gateway mode must be test or live.'];
        }

        if (! preg_match('/^[A-Z]{3}$/', (string) $gateway->currency_code)) {
            return ['ok' => false, 'message' => 'Currency code must be a 3-letter ISO code.'];
        }

        return match ($gateway->driver) {
            'log', 'manual' => [
                'ok' => true,
                'message' => strtoupper($gateway->driver).' gateway is ready for '.$gateway->mode.' settlements in '.$gateway->currency_code.'.'
                    .($amount ? ' Sample amount noted: '.number_format($amount, 2).' '.$gateway->currency_code.'.' : '')
                    .' No remote charge was created.',
            ],
            'razorpay' => $this->testKeyPair($gateway, 'Razorpay', $amount, requireKey: true, requireSecret: true, keyLabel: 'Key ID'),
            'stripe' => $this->testStripe($gateway, $amount),
            'paypal' => $this->testKeyPair($gateway, 'PayPal', $amount, requireKey: true, requireSecret: true, keyLabel: 'Client ID'),
            'payu', 'cashfree', 'phonepe' => $this->testKeyPair(
                $gateway,
                match ($gateway->driver) {
                    'payu' => 'PayU',
                    'cashfree' => 'Cashfree',
                    'phonepe' => 'PhonePe',
                    default => strtoupper($gateway->driver),
                },
                $amount,
                requireKey: true,
                requireSecret: true,
                keyLabel: 'Merchant key',
            ),
            default => ['ok' => false, 'message' => 'Unsupported payment driver.'],
        };
    }

    /**
     * @return array{ok: bool, message: string}
     */
    protected function testStripe(PaymentGateway $gateway, ?float $amount): array
    {
        if (! $gateway->public_key && ! $gateway->hasApiKey()) {
            return ['ok' => false, 'message' => 'Stripe publishable key is required.'];
        }
        if (! $gateway->hasApiSecret()) {
            return ['ok' => false, 'message' => 'Stripe secret key is required.'];
        }

        $secret = (string) $gateway->api_secret;
        $prefixOk = str_starts_with($secret, 'sk_') || strlen($secret) >= 20;
        if (! $prefixOk) {
            return ['ok' => false, 'message' => 'Stripe secret key looks invalid.'];
        }

        $msg = 'Stripe credentials are configured for '.$gateway->mode.' mode ('.$gateway->currency_code.').';
        if ($amount) {
            $msg .= ' Sample amount noted: '.number_format($amount, 2).' '.$gateway->currency_code.'.';
        }
        $msg .= ' Live charge was not created.';

        return ['ok' => true, 'message' => $msg];
    }

    /**
     * @return array{ok: bool, message: string}
     */
    protected function testKeyPair(
        PaymentGateway $gateway,
        string $label,
        ?float $amount,
        bool $requireKey,
        bool $requireSecret,
        string $keyLabel,
    ): array {
        if ($requireKey && ! $gateway->hasApiKey() && ! $gateway->public_key) {
            return ['ok' => false, 'message' => "{$label} {$keyLabel} is required."];
        }
        if ($requireSecret && ! $gateway->hasApiSecret()) {
            return ['ok' => false, 'message' => "{$label} secret key is required."];
        }
        if ($gateway->hasApiSecret() && strlen((string) $gateway->api_secret) < 8) {
            return ['ok' => false, 'message' => 'Secret key looks too short to be valid.'];
        }

        $msg = "{$label} credentials are present for {$gateway->mode} mode ({$gateway->currency_code}).";
        if ($amount) {
            $msg .= ' Sample amount noted: '.number_format($amount, 2).' '.$gateway->currency_code.'.';
        }
        $msg .= ' Live charge was not created.';

        return ['ok' => true, 'message' => $msg];
    }

    protected function validated(Request $request, ?PaymentGateway $existing = null): array
    {
        $codeRule = Rule::unique('platform_payment_gateways', 'code')->whereNull('deleted_at');
        if ($existing) {
            $codeRule = $codeRule->ignore($existing->id);
        }

        return $request->validate([
            'code' => ['required', 'string', 'max:40', 'regex:/^[A-Za-z0-9_-]+$/', $codeRule],
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'driver' => ['required', Rule::in(PaymentGateway::DRIVERS)],
            'mode' => ['required', Rule::in(PaymentGateway::MODES)],
            'merchant_id' => ['nullable', 'string', 'max:191'],
            'public_key' => ['nullable', 'string', 'max:255'],
            'api_key' => ['nullable', 'string', 'max:2000'],
            'api_secret' => ['nullable', 'string', 'max:2000'],
            'webhook_secret' => ['nullable', 'string', 'max:2000'],
            'currency_code' => ['required', 'string', 'size:3'],
            'statement_descriptor' => ['nullable', 'string', 'max:22'],
            'api_base_url' => ['nullable', 'string', 'max:255', 'url'],
            'is_default' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
    }

    protected function payloadFromValidated(array $data, ?PaymentGateway $existing = null): array
    {
        $isActive = array_key_exists('is_active', $data) ? (bool) $data['is_active'] : true;
        $isDefault = array_key_exists('is_default', $data) ? (bool) $data['is_default'] : false;
        if (! $isActive) {
            $isDefault = false;
        }

        $payload = [
            'code' => strtoupper(trim($data['code'])),
            'name' => trim($data['name']),
            'description' => $data['description'] ?? null,
            'driver' => $data['driver'],
            'mode' => $data['mode'],
            'merchant_id' => isset($data['merchant_id']) && $data['merchant_id'] !== ''
                ? trim($data['merchant_id'])
                : null,
            'public_key' => isset($data['public_key']) && $data['public_key'] !== ''
                ? trim($data['public_key'])
                : null,
            'currency_code' => strtoupper(trim($data['currency_code'])),
            'statement_descriptor' => $data['statement_descriptor'] ?? null,
            'api_base_url' => $data['api_base_url'] ?? null,
            'is_default' => $isDefault,
            'is_active' => $isActive,
            'notes' => $data['notes'] ?? null,
        ];

        if (array_key_exists('api_key', $data) && $data['api_key'] !== null && $data['api_key'] !== '') {
            $payload['api_key'] = $data['api_key'];
        } elseif (! $existing) {
            $payload['api_key'] = null;
        }

        if (array_key_exists('api_secret', $data) && $data['api_secret'] !== null && $data['api_secret'] !== '') {
            $payload['api_secret'] = $data['api_secret'];
        } elseif (! $existing) {
            $payload['api_secret'] = null;
        }

        if (array_key_exists('webhook_secret', $data) && $data['webhook_secret'] !== null && $data['webhook_secret'] !== '') {
            $payload['webhook_secret'] = $data['webhook_secret'];
        } elseif (! $existing) {
            $payload['webhook_secret'] = null;
        }

        return $payload;
    }

    protected function transform(PaymentGateway $gateway): array
    {
        return [
            'uuid' => $gateway->uuid,
            'code' => $gateway->code,
            'name' => $gateway->name,
            'description' => $gateway->description,
            'driver' => $gateway->driver,
            'mode' => $gateway->mode,
            'merchant_id' => $gateway->merchant_id,
            'public_key' => $gateway->public_key,
            'has_api_key' => $gateway->hasApiKey(),
            'has_api_secret' => $gateway->hasApiSecret(),
            'has_webhook_secret' => $gateway->hasWebhookSecret(),
            'currency_code' => $gateway->currency_code,
            'statement_descriptor' => $gateway->statement_descriptor,
            'api_base_url' => $gateway->api_base_url,
            'is_default' => (bool) $gateway->is_default,
            'is_active' => (bool) $gateway->is_active,
            'status' => $gateway->effectiveStatus(),
            'last_test_status' => $gateway->last_test_status ?: 'untested',
            'last_test_message' => $gateway->last_test_message,
            'last_tested_at' => optional($gateway->last_tested_at)?->toIso8601String(),
            'notes' => $gateway->notes,
            'created_at' => optional($gateway->created_at)?->toIso8601String(),
            'updated_at' => optional($gateway->updated_at)?->toIso8601String(),
        ];
    }
}
