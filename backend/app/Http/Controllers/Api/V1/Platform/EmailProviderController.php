<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Integrations\Models\EmailProvider;
use App\Domain\Shared\Support\ApiResponse;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class EmailProviderController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $status = $request->query('status');
        $driver = $request->query('driver');
        $search = $request->query('q');

        $query = EmailProvider::query()->orderByDesc('is_default')->orderBy('name');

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
                    ->orWhere('from_email', 'like', $term)
                    ->orWhere('host', 'like', $term)
                    ->orWhere('description', 'like', $term);
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $all = EmailProvider::query();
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
                'drivers' => EmailProvider::DRIVERS,
                'providers' => $items->getCollection()->map(fn (EmailProvider $p) => $this->transform($p))->values(),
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
        $provider = EmailProvider::query()->where('uuid', $uuid)->firstOrFail();

        return ApiResponse::success($this->transform($provider));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $provider = DB::transaction(function () use ($data) {
            $payload = $this->payloadFromValidated($data);
            if ($payload['is_default']) {
                EmailProvider::query()->where('is_default', true)->update(['is_default' => false]);
            }

            return EmailProvider::query()->create([
                'uuid' => (string) Str::uuid(),
                ...$payload,
                'last_test_status' => 'untested',
            ]);
        });

        return ApiResponse::success($this->transform($provider), status: 201);
    }

    public function update(Request $request, string $uuid): JsonResponse
    {
        $provider = EmailProvider::query()->where('uuid', $uuid)->firstOrFail();
        $data = $this->validated($request, $provider);

        DB::transaction(function () use ($provider, $data) {
            $payload = $this->payloadFromValidated($data, $provider);
            if ($payload['is_default']) {
                EmailProvider::query()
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
        $provider = EmailProvider::query()->where('uuid', $uuid)->firstOrFail();
        $provider->delete();

        return ApiResponse::success(['uuid' => $uuid, 'deleted' => true]);
    }

    public function toggle(string $uuid): JsonResponse
    {
        $provider = EmailProvider::query()->where('uuid', $uuid)->firstOrFail();
        $provider->is_active = ! $provider->is_active;
        if (! $provider->is_active) {
            $provider->is_default = false;
        }
        $provider->save();

        return ApiResponse::success($this->transform($provider->fresh()));
    }

    public function setDefault(string $uuid): JsonResponse
    {
        $provider = EmailProvider::query()->where('uuid', $uuid)->firstOrFail();
        if (! $provider->is_active) {
            throw ValidationException::withMessages([
                'status' => ['Activate the provider before setting it as default.'],
            ]);
        }

        DB::transaction(function () use ($provider) {
            EmailProvider::query()->where('is_default', true)->update(['is_default' => false]);
            $provider->is_default = true;
            $provider->save();
        });

        return ApiResponse::success($this->transform($provider->fresh()));
    }

    public function test(Request $request, string $uuid): JsonResponse
    {
        $data = $request->validate([
            'to_email' => ['nullable', 'email', 'max:191'],
        ]);

        $provider = EmailProvider::query()->where('uuid', $uuid)->firstOrFail();
        $result = $this->runConnectionCheck($provider, $data['to_email'] ?? null);

        $provider->last_test_status = $result['ok'] ? 'passed' : 'failed';
        $provider->last_test_message = $result['message'];
        $provider->last_tested_at = now();
        $provider->save();

        // Always 200 so the client can read ok + updated provider without treating a failed check as a transport error.
        return ApiResponse::success([
            'ok' => $result['ok'],
            'message' => $result['message'],
            'provider' => $this->transform($provider->fresh()),
        ]);
    }

    /**
     * @return array{ok: bool, message: string}
     */
    protected function runConnectionCheck(EmailProvider $provider, ?string $toEmail): array
    {
        if (! filter_var($provider->from_email, FILTER_VALIDATE_EMAIL)) {
            return ['ok' => false, 'message' => 'From email address is invalid.'];
        }

        return match ($provider->driver) {
            'log' => [
                'ok' => true,
                'message' => 'Log driver is ready. Messages will be written to the application log (no remote send).'
                    .($toEmail ? " Test recipient noted: {$toEmail}." : ''),
            ],
            'smtp' => $this->testSmtp($provider, $toEmail),
            'sendgrid', 'postmark', 'resend' => $this->testApiKeyDriver($provider, $toEmail),
            'mailgun' => $this->testMailgun($provider, $toEmail),
            'ses' => $this->testSes($provider, $toEmail),
            default => ['ok' => false, 'message' => 'Unsupported email driver.'],
        };
    }

    /**
     * @return array{ok: bool, message: string}
     */
    protected function testSmtp(EmailProvider $provider, ?string $toEmail): array
    {
        if (! $provider->host || ! $provider->port) {
            return ['ok' => false, 'message' => 'SMTP host and port are required.'];
        }

        $errno = 0;
        $errstr = '';
        $target = ($provider->encryption === 'ssl' ? 'ssl://' : '').$provider->host;
        $fp = @stream_socket_client(
            $target.':'.$provider->port,
            $errno,
            $errstr,
            5,
            STREAM_CLIENT_CONNECT
        );

        if (! $fp) {
            return [
                'ok' => false,
                'message' => "Could not reach SMTP {$provider->host}:{$provider->port} — {$errstr} ({$errno}).",
            ];
        }

        stream_set_timeout($fp, 5);
        $banner = fgets($fp, 512) ?: '';
        fclose($fp);

        $msg = 'SMTP host is reachable';
        if (trim($banner) !== '') {
            $msg .= ' (banner received)';
        }
        if ($provider->username && ! $provider->hasPassword()) {
            $msg .= '. Warning: username is set but password is missing.';
        }
        if ($toEmail) {
            $msg .= ". Configuration check complete for recipient {$toEmail} (no message sent).";
        } else {
            $msg .= '. Configuration check complete (no message sent).';
        }

        return ['ok' => true, 'message' => $msg];
    }

    /**
     * @return array{ok: bool, message: string}
     */
    protected function testApiKeyDriver(EmailProvider $provider, ?string $toEmail): array
    {
        if (! $provider->hasApiKey()) {
            return ['ok' => false, 'message' => strtoupper($provider->driver).' API key is required.'];
        }

        $key = (string) $provider->api_key;
        if (strlen($key) < 8) {
            return ['ok' => false, 'message' => 'API key looks too short to be valid.'];
        }

        return [
            'ok' => true,
            'message' => strtoupper($provider->driver).' credentials are present and from-address is valid.'
                .($toEmail ? " Ready to send to {$toEmail}." : ' Ready for outbound mail.')
                .' Live API send was not performed.',
        ];
    }

    /**
     * @return array{ok: bool, message: string}
     */
    protected function testMailgun(EmailProvider $provider, ?string $toEmail): array
    {
        if (! $provider->hasApiKey()) {
            return ['ok' => false, 'message' => 'Mailgun API key is required.'];
        }
        if (! $provider->api_domain) {
            return ['ok' => false, 'message' => 'Mailgun sending domain is required.'];
        }

        return [
            'ok' => true,
            'message' => "Mailgun domain {$provider->api_domain} and API key are configured."
                .($toEmail ? " Ready to send to {$toEmail}." : '')
                .' Live API send was not performed.',
        ];
    }

    /**
     * @return array{ok: bool, message: string}
     */
    protected function testSes(EmailProvider $provider, ?string $toEmail): array
    {
        if (! $provider->hasApiKey()) {
            return ['ok' => false, 'message' => 'SES access key / secret is required in API key field.'];
        }
        if (! $provider->api_domain) {
            return ['ok' => false, 'message' => 'SES region is required (stored as API domain).'];
        }

        return [
            'ok' => true,
            'message' => "SES region {$provider->api_domain} credentials are configured."
                .($toEmail ? " Ready to send to {$toEmail}." : '')
                .' Live API send was not performed.',
        ];
    }

    protected function validated(Request $request, ?EmailProvider $existing = null): array
    {
        $codeRule = Rule::unique('platform_email_providers', 'code')->whereNull('deleted_at');
        if ($existing) {
            $codeRule = $codeRule->ignore($existing->id);
        }

        return $request->validate([
            'code' => ['required', 'string', 'max:40', 'regex:/^[A-Za-z0-9_-]+$/', $codeRule],
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'driver' => ['required', Rule::in(EmailProvider::DRIVERS)],
            'host' => ['nullable', 'string', 'max:191'],
            'port' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'encryption' => ['nullable', Rule::in(['tls', 'ssl', 'none'])],
            'username' => ['nullable', 'string', 'max:191'],
            'password' => ['nullable', 'string', 'max:500'],
            'api_key' => ['nullable', 'string', 'max:2000'],
            'api_domain' => ['nullable', 'string', 'max:191'],
            'from_email' => ['required', 'email', 'max:191'],
            'from_name' => ['nullable', 'string', 'max:120'],
            'reply_to' => ['nullable', 'email', 'max:191'],
            'is_default' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
    }

    protected function payloadFromValidated(array $data, ?EmailProvider $existing = null): array
    {
        $isActive = array_key_exists('is_active', $data) ? (bool) $data['is_active'] : true;
        $isDefault = array_key_exists('is_default', $data) ? (bool) $data['is_default'] : false;
        if (! $isActive) {
            $isDefault = false;
        }

        $encryption = $data['encryption'] ?? null;
        if ($encryption === 'none') {
            $encryption = null;
        }

        $payload = [
            'code' => strtoupper(trim($data['code'])),
            'name' => trim($data['name']),
            'description' => $data['description'] ?? null,
            'driver' => $data['driver'],
            'host' => $data['host'] ?? null,
            'port' => $data['port'] ?? null,
            'encryption' => $encryption,
            'username' => $data['username'] ?? null,
            'api_domain' => $data['api_domain'] ?? null,
            'from_email' => strtolower(trim($data['from_email'])),
            'from_name' => $data['from_name'] ?? null,
            'reply_to' => isset($data['reply_to']) ? strtolower(trim($data['reply_to'])) : null,
            'is_default' => $isDefault,
            'is_active' => $isActive,
            'notes' => $data['notes'] ?? null,
        ];

        // Only overwrite secrets when a new value is provided
        if (array_key_exists('password', $data) && $data['password'] !== null && $data['password'] !== '') {
            $payload['password'] = $data['password'];
        } elseif (! $existing) {
            $payload['password'] = null;
        }

        if (array_key_exists('api_key', $data) && $data['api_key'] !== null && $data['api_key'] !== '') {
            $payload['api_key'] = $data['api_key'];
        } elseif (! $existing) {
            $payload['api_key'] = null;
        }

        return $payload;
    }

    protected function transform(EmailProvider $provider): array
    {
        return [
            'uuid' => $provider->uuid,
            'code' => $provider->code,
            'name' => $provider->name,
            'description' => $provider->description,
            'driver' => $provider->driver,
            'host' => $provider->host,
            'port' => $provider->port,
            'encryption' => $provider->encryption ?: 'none',
            'username' => $provider->username,
            'has_password' => $provider->hasPassword(),
            'has_api_key' => $provider->hasApiKey(),
            'api_domain' => $provider->api_domain,
            'from_email' => $provider->from_email,
            'from_name' => $provider->from_name,
            'reply_to' => $provider->reply_to,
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
