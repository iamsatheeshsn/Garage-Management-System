<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Integrations\Models\WhatsAppProvider;
use App\Domain\Shared\Support\ApiResponse;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class WhatsAppProviderController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $status = $request->query('status');
        $driver = $request->query('driver');
        $search = $request->query('q');

        $query = WhatsAppProvider::query()->orderByDesc('is_default')->orderBy('name');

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
                    ->orWhere('display_phone', 'like', $term)
                    ->orWhere('phone_number_id', 'like', $term)
                    ->orWhere('business_account_id', 'like', $term)
                    ->orWhere('description', 'like', $term);
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $all = WhatsAppProvider::query();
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
                'drivers' => WhatsAppProvider::DRIVERS,
                'providers' => $items->getCollection()->map(fn (WhatsAppProvider $p) => $this->transform($p))->values(),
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
        $provider = WhatsAppProvider::query()->where('uuid', $uuid)->firstOrFail();

        return ApiResponse::success($this->transform($provider));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $provider = DB::transaction(function () use ($data) {
            $payload = $this->payloadFromValidated($data);
            if ($payload['is_default']) {
                WhatsAppProvider::query()->where('is_default', true)->update(['is_default' => false]);
            }

            return WhatsAppProvider::query()->create([
                'uuid' => (string) Str::uuid(),
                ...$payload,
                'last_test_status' => 'untested',
            ]);
        });

        return ApiResponse::success($this->transform($provider), status: 201);
    }

    public function update(Request $request, string $uuid): JsonResponse
    {
        $provider = WhatsAppProvider::query()->where('uuid', $uuid)->firstOrFail();
        $data = $this->validated($request, $provider);

        DB::transaction(function () use ($provider, $data) {
            $payload = $this->payloadFromValidated($data, $provider);
            if ($payload['is_default']) {
                WhatsAppProvider::query()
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
        $provider = WhatsAppProvider::query()->where('uuid', $uuid)->firstOrFail();
        $provider->delete();

        return ApiResponse::success(['uuid' => $uuid, 'deleted' => true]);
    }

    public function toggle(string $uuid): JsonResponse
    {
        $provider = WhatsAppProvider::query()->where('uuid', $uuid)->firstOrFail();
        $provider->is_active = ! $provider->is_active;
        if (! $provider->is_active) {
            $provider->is_default = false;
        }
        $provider->save();

        return ApiResponse::success($this->transform($provider->fresh()));
    }

    public function setDefault(string $uuid): JsonResponse
    {
        $provider = WhatsAppProvider::query()->where('uuid', $uuid)->firstOrFail();
        if (! $provider->is_active) {
            throw ValidationException::withMessages([
                'status' => ['Activate the provider before setting it as default.'],
            ]);
        }

        DB::transaction(function () use ($provider) {
            WhatsAppProvider::query()->where('is_default', true)->update(['is_default' => false]);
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

        $provider = WhatsAppProvider::query()->where('uuid', $uuid)->firstOrFail();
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
    protected function runConnectionCheck(WhatsAppProvider $provider, ?string $toPhone): array
    {
        if (trim((string) $provider->display_phone) === '') {
            return ['ok' => false, 'message' => 'Display phone number is required.'];
        }

        return match ($provider->driver) {
            'log' => [
                'ok' => true,
                'message' => 'Log driver is ready. Messages will be written to the application log (no remote send).'
                    .($toPhone ? " Test recipient noted: {$toPhone}." : ''),
            ],
            'meta' => $this->testMeta($provider, $toPhone),
            'twilio' => $this->testTwilio($provider, $toPhone),
            'messagebird', 'gupshup', 'dialog360' => $this->testTokenDriver($provider, $toPhone),
            default => ['ok' => false, 'message' => 'Unsupported WhatsApp driver.'],
        };
    }

    /**
     * @return array{ok: bool, message: string}
     */
    protected function testMeta(WhatsAppProvider $provider, ?string $toPhone): array
    {
        if (! $provider->phone_number_id) {
            return ['ok' => false, 'message' => 'Meta Phone Number ID is required.'];
        }
        if (! $provider->hasApiToken()) {
            return ['ok' => false, 'message' => 'Meta permanent access token is required.'];
        }
        if (strlen((string) $provider->api_token) < 20) {
            return ['ok' => false, 'message' => 'Access token looks too short to be valid.'];
        }

        $msg = 'Meta Cloud API Phone Number ID and access token are configured; display '.$provider->display_phone.'.';
        if ($provider->business_account_id) {
            $msg .= ' WABA '.$provider->business_account_id.'.';
        }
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
    protected function testTwilio(WhatsAppProvider $provider, ?string $toPhone): array
    {
        if (! $provider->business_account_id) {
            return ['ok' => false, 'message' => 'Twilio Account SID is required (stored as business account ID).'];
        }
        if (! $provider->hasApiSecret()) {
            return ['ok' => false, 'message' => 'Twilio Auth Token (API secret) is required.'];
        }

        $msg = 'Twilio WhatsApp credentials are configured; sender '.$provider->display_phone.'.';
        if ($toPhone) {
            $msg .= " Ready for {$toPhone}.";
        }
        $msg .= ' Live API send was not performed.';

        return ['ok' => true, 'message' => $msg];
    }

    /**
     * @return array{ok: bool, message: string}
     */
    protected function testTokenDriver(WhatsAppProvider $provider, ?string $toPhone): array
    {
        $label = match ($provider->driver) {
            'messagebird' => 'MessageBird',
            'gupshup' => 'Gupshup',
            'dialog360' => '360Dialog',
            default => strtoupper($provider->driver),
        };

        if (! $provider->hasApiToken()) {
            return ['ok' => false, 'message' => "{$label} API token is required."];
        }
        if (strlen((string) $provider->api_token) < 8) {
            return ['ok' => false, 'message' => 'API token looks too short to be valid.'];
        }

        $msg = "{$label} token is present and display phone {$provider->display_phone} is set.";
        if ($toPhone) {
            $msg .= " Ready to send to {$toPhone}.";
        } else {
            $msg .= ' Ready for outbound WhatsApp.';
        }
        $msg .= ' Live API send was not performed.';

        return ['ok' => true, 'message' => $msg];
    }

    protected function validated(Request $request, ?WhatsAppProvider $existing = null): array
    {
        $codeRule = Rule::unique('platform_whatsapp_providers', 'code')->whereNull('deleted_at');
        if ($existing) {
            $codeRule = $codeRule->ignore($existing->id);
        }

        return $request->validate([
            'code' => ['required', 'string', 'max:40', 'regex:/^[A-Za-z0-9_-]+$/', $codeRule],
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'driver' => ['required', Rule::in(WhatsAppProvider::DRIVERS)],
            'phone_number_id' => ['nullable', 'string', 'max:80'],
            'business_account_id' => ['nullable', 'string', 'max:80'],
            'api_token' => ['nullable', 'string', 'max:4000'],
            'api_secret' => ['nullable', 'string', 'max:2000'],
            'display_phone' => ['required', 'string', 'max:40'],
            'api_base_url' => ['nullable', 'string', 'max:255', 'url'],
            'webhook_verify_token' => ['nullable', 'string', 'max:191'],
            'is_default' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
    }

    protected function payloadFromValidated(array $data, ?WhatsAppProvider $existing = null): array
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
            'phone_number_id' => isset($data['phone_number_id']) && $data['phone_number_id'] !== ''
                ? trim($data['phone_number_id'])
                : null,
            'business_account_id' => isset($data['business_account_id']) && $data['business_account_id'] !== ''
                ? trim($data['business_account_id'])
                : null,
            'display_phone' => trim($data['display_phone']),
            'api_base_url' => $data['api_base_url'] ?? null,
            'webhook_verify_token' => isset($data['webhook_verify_token']) && $data['webhook_verify_token'] !== ''
                ? trim($data['webhook_verify_token'])
                : null,
            'is_default' => $isDefault,
            'is_active' => $isActive,
            'notes' => $data['notes'] ?? null,
        ];

        if (array_key_exists('api_token', $data) && $data['api_token'] !== null && $data['api_token'] !== '') {
            $payload['api_token'] = $data['api_token'];
        } elseif (! $existing) {
            $payload['api_token'] = null;
        }

        if (array_key_exists('api_secret', $data) && $data['api_secret'] !== null && $data['api_secret'] !== '') {
            $payload['api_secret'] = $data['api_secret'];
        } elseif (! $existing) {
            $payload['api_secret'] = null;
        }

        return $payload;
    }

    protected function transform(WhatsAppProvider $provider): array
    {
        return [
            'uuid' => $provider->uuid,
            'code' => $provider->code,
            'name' => $provider->name,
            'description' => $provider->description,
            'driver' => $provider->driver,
            'phone_number_id' => $provider->phone_number_id,
            'business_account_id' => $provider->business_account_id,
            'has_api_token' => $provider->hasApiToken(),
            'has_api_secret' => $provider->hasApiSecret(),
            'display_phone' => $provider->display_phone,
            'api_base_url' => $provider->api_base_url,
            'webhook_verify_token' => $provider->webhook_verify_token,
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
