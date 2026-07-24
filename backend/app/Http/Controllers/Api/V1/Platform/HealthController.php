<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Identity\Models\PlatformUser;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Enums\TenantStatus;
use App\Domain\Tenancy\Models\Tenant;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Throwable;

class HealthController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $started = microtime(true);
        $components = [];

        $components[] = [
            'key' => 'api',
            'label' => 'API',
            'status' => 'ok',
            'detail' => 'Control plane responding',
        ];

        $components[] = $this->checkDatabase();
        $components[] = $this->checkCache();
        $components[] = $this->checkStorage();
        $components[] = $this->checkQueue();

        $latencyMs = (int) round((microtime(true) - $started) * 1000);

        $statuses = array_column($components, 'status');
        $overall = 'healthy';
        if (in_array('error', $statuses, true)) {
            $overall = 'critical';
        } elseif (in_array('warn', $statuses, true)) {
            $overall = 'degraded';
        }

        $byStatus = Tenant::query()
            ->select('status', DB::raw('COUNT(*) as total'))
            ->groupBy('status')
            ->get()
            ->mapWithKeys(function ($row) {
                $status = $row->status instanceof TenantStatus
                    ? $row->status->value
                    : (string) $row->status;

                return [$status => (int) $row->total];
            })
            ->all();

        return ApiResponse::success([
            'overall' => $overall,
            'checked_at' => now()->toIso8601String(),
            'latency_ms' => $latencyMs,
            'components' => $components,
            'runtime' => [
                'php_version' => PHP_VERSION,
                'laravel_version' => app()->version(),
                'app_env' => (string) config('app.env'),
                'app_debug' => (bool) config('app.debug'),
                'timezone' => (string) config('app.timezone'),
                'queue_connection' => (string) config('queue.default', 'sync'),
                'cache_store' => (string) config('cache.default', 'file'),
            ],
            'platform' => [
                'garages_total' => (int) array_sum($byStatus),
                'garages_active' => (int) ($byStatus['active'] ?? 0),
                'garages_trial' => (int) ($byStatus['trial'] ?? 0),
                'garages_suspended' => (int) ($byStatus['suspended'] ?? 0),
                'platform_users' => PlatformUser::query()->count(),
            ],
        ]);
    }

    /**
     * @return array{key: string, label: string, status: string, detail: string}
     */
    protected function checkDatabase(): array
    {
        try {
            $t0 = microtime(true);
            DB::connection()->getPdo();
            DB::select('select 1');
            $ms = (int) round((microtime(true) - $t0) * 1000);

            return [
                'key' => 'database',
                'label' => 'Database',
                'status' => $ms > 500 ? 'warn' : 'ok',
                'detail' => $ms > 500
                    ? "Connected · slow response ({$ms} ms)"
                    : "Connected · {$ms} ms",
            ];
        } catch (Throwable $e) {
            return [
                'key' => 'database',
                'label' => 'Database',
                'status' => 'error',
                'detail' => 'Connection failed',
            ];
        }
    }

    /**
     * @return array{key: string, label: string, status: string, detail: string}
     */
    protected function checkCache(): array
    {
        try {
            $key = 'gms.platform.health.'.uniqid('', true);
            Cache::put($key, '1', 10);
            $ok = Cache::get($key) === '1';
            Cache::forget($key);
            $store = (string) config('cache.default', 'file');

            return [
                'key' => 'cache',
                'label' => 'Cache',
                'status' => $ok ? 'ok' : 'error',
                'detail' => $ok ? "Store “{$store}” writable" : "Store “{$store}” read/write failed",
            ];
        } catch (Throwable) {
            return [
                'key' => 'cache',
                'label' => 'Cache',
                'status' => 'error',
                'detail' => 'Cache check failed',
            ];
        }
    }

    /**
     * @return array{key: string, label: string, status: string, detail: string}
     */
    protected function checkStorage(): array
    {
        try {
            $disk = Storage::disk('local');
            $path = 'health/'.uniqid('probe_', true).'.txt';
            $disk->put($path, 'ok');
            $ok = $disk->exists($path) && $disk->get($path) === 'ok';
            $disk->delete($path);

            return [
                'key' => 'storage',
                'label' => 'Storage',
                'status' => $ok ? 'ok' : 'error',
                'detail' => $ok ? 'Local disk writable' : 'Local disk read/write failed',
            ];
        } catch (Throwable) {
            return [
                'key' => 'storage',
                'label' => 'Storage',
                'status' => 'error',
                'detail' => 'Storage check failed',
            ];
        }
    }

    /**
     * @return array{key: string, label: string, status: string, detail: string}
     */
    protected function checkQueue(): array
    {
        $driver = (string) config('queue.default', 'sync');
        $status = 'ok';
        $detail = "Driver “{$driver}”";

        if ($driver === 'sync') {
            $status = 'warn';
            $detail = 'Using sync driver — jobs run inline (fine for local)';
        }

        return [
            'key' => 'queue',
            'label' => 'Queue',
            'status' => $status,
            'detail' => $detail,
        ];
    }
}
