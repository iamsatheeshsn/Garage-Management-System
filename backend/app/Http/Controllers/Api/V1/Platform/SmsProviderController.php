<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Integrations\Models\SmsProvider;
use App\Domain\Shared\Support\ApiResponse;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class SmsProviderController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $status = $request->query('status');
        $driver = $request->query('driver');
        $search = $request->query('q');

        $query = SmsProvider::query()->orderByDesc('is_default')->orderBy('name');

        if ($status === 'active') {
            $query->where('is_active', true);
        } elseif ($status === 'inactive') {
            $query->where('is_active', false);
        }

        if (is_string($driver) && $driver !== '') {
            $query->where('driver', $driver);
        }

        if (is_string($search) && trim($search) !== '') {
            $term = '%'.trim($search).'%';
            $query->where(function ($q) use ($term) {
                $q->where('code', 'like', $term)
                    ->orWhere('name', 'like', $term)
                    ->orWhere('sender_id', 'like', $term)
                    ->orWhere('account_sid', 'like', $term)
                    ->orWhere('description', 'like', $term);
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $all = SmsProvider::query();
        $summary = [
            'total' => (clone $all)->count(),
            'active' => (clone $all)->where('is_active', true)->count(),
            'inactive' => (clone $all)->where('is_active', false)->count(),
            'defaults' => (clone $all)->where('is_default', true)->where('is_active', true)->count(),
            'tested_ok' => (clone $all)->where('last_test_status', 'passed')->count(),
            'tested_failed' => (clone $all)->where('last_test_status', 'failed')->count(),
        ];

        return ApiResponse::success(
            [
                'summary' => $summary,
                'drivers' => SmsProvider::DRIVERS,
                'providers' => $items->getCollection()->map(fn (SmsProvider $p) => $this->transform($p))->values(),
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
        $provider = SmsProvider::query()->where('uuid', $uuid)->firstOrFail();

        return ApiResponse::success($this->transform($provider));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $provider = DB::transaction(function () use ($data) {
            $payload = $this->payloadFromValidated($data);
            if ($payload['is_default']) {
                SmsProvider::query()->where('is_default', true)->update(['is_default' => false]);
            }

            return SmsProvider::query()->create([
                'uuid' => (string) Str::uuid(),
                ...$payload,
                'last_test_status' => 'untested',
            ]);
        });

        return ApiResponse::success($this->transform($provider), status: 201);
    }

    public function update(Request $request, string $uuid): JsonResponse
    {
        $provider = SmsProvider::query()->where('uuid', $uuid)->firstOrFail();
        $data = $this->validated($request, $provider);

        DB::transaction(function () use ($provider, $data) {
            $payload = $this->payloadFromValidated($data, $provider);
            if ($payload['is_default']) {
                SmsProvider::query()
                    ->where('is_default', true)
                    ->where('id', '!=', $provider->id)
                    ->update(['is_default' => false]);
            }
            $provider->fill($payload)->save();
        });

        return ApiResponse::success($this->transform($provider->fresh()));
    }

    public function destroy(string $uuid): JsonResponse
    {
        $provider = SmsProvider::query()->where('uuid', $uuid)->firstOrFail();
        $provider->delete();

        return ApiResponse::success(['uuid' => $uuid, 'deleted' => true]);
    }

    public function toggle(string $uuid): JsonResponse
    {
        $provider = SmsProvider::query()->where('uuid', $uuid)->firstOrFail();
        $provider->is_active = ! $provider->is_active;
        if (! $provider->is_active) {
            $provider->is_default = false;
        }
        $provider->save();

        return ApiResponse::success($this->transform($provider->fresh()));
    }

    public function setDefault(string $uuid): JsonResponse
    {
        $provider = SmsProvider::query()->where('uuid', $uuid)->firstOrFail();
        if (! $provider->is_active) {
            throw ValidationException::withMessages([
                'status' => ['Activate the provider before setting it as default.'],
            ]);
        }

        DB::transaction(function () use ($provider) {
            SmsProvider::query()->where('is_default', true)->update(['is_default' => false]);
            $provider->is_default = true;
            $provider->save();
        });

        return ApiResponse::success($this->transform($provider->fresh()));
    }

    public function test(Request $request, string $uuid): JsonResponse
    {
        $data = $request->validate([
            'to_phone' => ['nullable', 'string', 'max:32'],
        ]);

        $provider = SmsProvider::query()->where('uuid', $uuid)->firstOrFail();
        $result = $this->runConnectionCheck($provider, $data['to_phone'] ?? null);

        $provider->last_test_status = $result['ok'] ? 'passed' : 'failed';
        $provider->last_test_message = $result['message'];
        $provider->last_tested_at = now();
        $provider->save();

        return ApiResponse::success([
            'ok' => $result['ok'],
            'message' => $result['message'],
            'provider' => $this->transform($provider->fresh()),
        ]);
    }

    /**
     * @return array{ok: bool, message: string}
     */
    protected function runConnectionCheck(SmsProvider $provider, ?string $toPhone): array
    {
        if (trim((string) $provider->sender_id) === '') {
            return ['ok' => false, 'message' => 'Sender ID / from number is required.'];
        }

        return match ($provider->driver) {
            'log' => [
                'ok' => true,
                'message' => 'Log driver is ready. Messages will be written to the application log (no remote send).'
                    .($toPhone ? " Test recipient noted: {$toPhone}." : ''),
            ],
            'twilio' => $this->testTwilio($provider, $toPhone),
            'vonage' => $this->testKeySecret($provider, 'Vonage', $toPhone, requireKey: true, requireSecret: true),
            'messagebird', 'plivo' => $this->testKeySecret($provider, strtoupper($provider->driver), $toPhone, requireKey: true, requireSecret: false),
            'msg91', 'textlocal' => $this->testKeySecret($provider, strtoupper($provider->driver), $toPhone, requireKey: true, requireSecret: false),
            default => ['ok' => false, 'message' => 'Unsupported SMS driver.'],
        };
    }

    /**
     * @return array{ok: bool, message: string}
     */
    protected function testTwilio(SmsProvider $provider, ?string $toPhone): array
    {
        if (! $provider->account_sid) {
            return ['ok' => false, 'message' => 'Twilio Account SID is required.'];
        }
        if (! $provider->hasApiSecret()) {
            return ['ok' => false, 'message' => 'Twilio Auth Token (API secret) is required.'];
        }
        if (! str_starts_with($provider->account_sid, 'AC') && strlen($provider->account_sid) < 8) {
            return ['ok' => false, 'message' => 'Twilio Account SID looks invalid.'];
        }

        $msg = 'Twilio Account SID and Auth Token are configured; sender '.$provider->sender_id.' is set.';
        if ($toPhone) {
            $msg .= " Configuration check complete for recipient {$toPhone} (no message sent).";
        } else {
            $msg .= ' Configuration check complete (no message sent).';
        }

        return ['ok' => true, 'message' => $msg];
    }

    /**
     * @return array{ok: bool, message: string}
     */
    protected function testKeySecret(
        SmsProvider $provider,
        string $label,
        ?string $toPhone,
        bool $requireKey,
        bool $requireSecret,
    ): array {
        if ($requireKey && ! $provider->hasApiKey()) {
            return ['ok' => false, 'message' => "{$label} API key is required."];
        }
        if ($requireSecret && ! $provider->hasApiSecret()) {
            return ['ok' => false, 'message' => "{$label} API secret is required."];
        }
        if ($requireKey && $provider->hasApiKey() && strlen((string) $provider->api_key) < 8) {
            return ['ok' => false, 'message' => 'API key looks too short to be valid.'];
        }

        $msg = "{$label} credentials are present and sender {$provider->sender_id} is set.";
        if ($toPhone) {
            $msg .= " Ready to send to {$toPhone}.";
        } else {
            $msg .= ' Ready for outbound SMS.';
        }
        $msg .= ' Live API send was not performed.';

        return ['ok' => true, 'message' => $msg];
    }

    protected function validated(Request $request, ?SmsProvider $existing = null): array
    {
        $codeRule = Rule::unique('platform_sms_providers', 'code')->whereNull('deleted_at');
        if ($existing) {
            $codeRule = $codeRule->ignore($existing->id);
        }

        return $request->validate([
            'code' => ['required', 'string', 'max:40', 'regex:/^[A-Za-z0-9_-]+$/', $codeRule],
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'driver' => ['required', Rule::in(SmsProvider::DRIVERS)],
            'account_sid' => ['nullable', 'string', 'max:191'],
            'api_key' => ['nullable', 'string', 'max:2000'],
            'api_secret' => ['nullable', 'string', 'max:2000'],
            'sender_id' => ['required', 'string', 'max:40'],
            'api_base_url' => ['nullable', 'string', 'max:255', 'url'],
            'country_code' => ['nullable', 'string', 'max:8'],
            'is_default' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
    }

    protected function payloadFromValidated(array $data, ?SmsProvider $existing = null): array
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
            'account_sid' => isset($data['account_sid']) && $data['account_sid'] !== ''
                ? trim($data['account_sid'])
                : null,
            'sender_id' => trim($data['sender_id']),
            'api_base_url' => $data['api_base_url'] ?? null,
            'country_code' => isset($data['country_code']) && $data['country_code'] !== ''
                ? strtoupper(trim($data['country_code']))
                : null,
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

        return $payload;
    }

    protected function transform(SmsProvider $provider): array
    {
        return [
            'uuid' => $provider->uuid,
            'code' => $provider->code,
            'name' => $provider->name,
            'description' => $provider->description,
            'driver' => $provider->driver,
            'account_sid' => $provider->account_sid,
            'has_api_key' => $provider->hasApiKey(),
            'has_api_secret' => $provider->hasApiSecret(),
            'sender_id' => $provider->sender_id,
            'api_base_url' => $provider->api_base_url,
            'country_code' => $provider->country_code,
            'is_default' => (bool) $provider->is_default,
            'is_active' => (bool) $provider->is_active,
            'status' => $provider->effectiveStatus(),
            'last_test_status' => $provider->last_test_status ?: 'untested',
            'last_test_message' => $provider->last_test_message,
            'last_tested_at' => optional($provider->last_tested_at)?->toIso8601String(),
            'notes' => $provider->notes,
            'created_at' => optional($provider->created_at)?->toIso8601String(),
            'updated_at' => optional($provider->updated_at)?->toIso8601String(),
        ];
    }
}
