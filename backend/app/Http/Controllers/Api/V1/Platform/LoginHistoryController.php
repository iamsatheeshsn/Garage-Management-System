<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Identity\Models\CustomerUser;
use App\Domain\Identity\Models\PlatformUser;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Shared\Models\AuditLog;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Models\Tenant;
use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class LoginHistoryController extends Controller
{
    public const AUTH_ACTIONS = [
        'platform.login',
        'platform.logout',
        'staff.login',
        'staff.logout',
        'customer.login',
        'customer.logout',
        'portal.login',
        'portal.logout',
    ];

    public function index(Request $request): JsonResponse
    {
        $from = $this->parseDate($request->query('from'), now()->subDays(30)->toDateString());
        $to = $this->parseDate($request->query('to'), now()->toDateString());
        if ($from->gt($to)) {
            [$from, $to] = [$to->copy()->startOfDay(), $from->copy()->endOfDay()];
        } else {
            $from = $from->startOfDay();
            $to = $to->endOfDay();
        }

        $event = is_string($request->query('event')) ? trim($request->query('event')) : '';
        $realm = is_string($request->query('realm')) ? trim($request->query('realm')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $tenant = $this->resolveTenantFilter($request);

        $query = AuditLog::query()
            ->whereIn('action', self::AUTH_ACTIONS)
            ->whereBetween('created_at', [$from, $to])
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if ($tenant) {
            $query->where('tenant_id', $tenant->id);
        }

        if ($event === 'login') {
            $query->where('action', 'like', '%.login');
        } elseif ($event === 'logout') {
            $query->where('action', 'like', '%.logout');
        }

        if ($realm !== '') {
            $query->where('action', 'like', $realm.'.%');
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $platformIds = PlatformUser::query()->where(function ($q) use ($term) {
                $q->where('email', 'like', $term)->orWhere('name', 'like', $term);
            })->pluck('id');
            $staffIds = StaffUser::query()->withoutGlobalScopes()->where(function ($q) use ($term) {
                $q->where('email', 'like', $term)->orWhere('name', 'like', $term);
            })->pluck('id');
            $customerIds = CustomerUser::query()->withoutGlobalScopes()->where(function ($q) use ($term) {
                $q->where('email', 'like', $term)->orWhere('name', 'like', $term);
            })->pluck('id');

            $query->where(function ($q) use ($term, $search, $platformIds, $staffIds, $customerIds) {
                $q->where('action', 'like', $term)
                    ->orWhere('ip_address', 'like', $term)
                    ->orWhere('user_agent', 'like', $term)
                    ->orWhere('actor_type', 'like', $term);
                if (ctype_digit($search)) {
                    $q->orWhere('id', (int) $search)
                        ->orWhere('actor_id', (int) $search);
                }
                if ($platformIds->isNotEmpty()) {
                    $q->orWhere(function ($inner) use ($platformIds) {
                        $inner->where('actor_type', 'platform_user')->whereIn('actor_id', $platformIds);
                    });
                }
                if ($staffIds->isNotEmpty()) {
                    $q->orWhere(function ($inner) use ($staffIds) {
                        $inner->where('actor_type', 'staff_user')->whereIn('actor_id', $staffIds);
                    });
                }
                if ($customerIds->isNotEmpty()) {
                    $q->orWhere(function ($inner) use ($customerIds) {
                        $inner->where('actor_type', 'customer_user')->whereIn('actor_id', $customerIds);
                    });
                }
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $summaryQuery = AuditLog::query()
            ->whereIn('action', self::AUTH_ACTIONS)
            ->whereBetween('created_at', [$from, $to]);
        if ($tenant) {
            $summaryQuery->where('tenant_id', $tenant->id);
        }

        $todayStart = now()->startOfDay();
        $summary = [
            'total' => (clone $summaryQuery)->count(),
            'today' => (clone $summaryQuery)->where('created_at', '>=', $todayStart)->count(),
            'logins' => (clone $summaryQuery)->where('action', 'like', '%.login')->count(),
            'logouts' => (clone $summaryQuery)->where('action', 'like', '%.logout')->count(),
            'platform' => (clone $summaryQuery)->where('action', 'like', 'platform.%')->count(),
            'staff' => (clone $summaryQuery)->where('action', 'like', 'staff.%')->count(),
            'customer' => (clone $summaryQuery)->where(function ($q) {
                $q->where('action', 'like', 'customer.%')
                    ->orWhere('action', 'like', 'portal.%');
            })->count(),
            'unique_actors' => (int) ((clone $summaryQuery)
                ->whereNotNull('actor_id')
                ->selectRaw('COUNT(DISTINCT CONCAT(actor_type, \':\', actor_id)) as aggregate')
                ->value('aggregate') ?? 0),
            'unique_ips' => (int) ((clone $summaryQuery)
                ->whereNotNull('ip_address')
                ->where('ip_address', '!=', '')
                ->distinct('ip_address')
                ->count('ip_address')),
        ];

        $byRealm = [
            ['realm' => 'platform', 'label' => 'Platform', 'logins' => (clone $summaryQuery)->where('action', 'platform.login')->count(), 'logouts' => (clone $summaryQuery)->where('action', 'platform.logout')->count()],
            ['realm' => 'staff', 'label' => 'Staff', 'logins' => (clone $summaryQuery)->where('action', 'staff.login')->count(), 'logouts' => (clone $summaryQuery)->where('action', 'staff.logout')->count()],
            ['realm' => 'customer', 'label' => 'Customer', 'logins' => (clone $summaryQuery)->whereIn('action', ['customer.login', 'portal.login'])->count(), 'logouts' => (clone $summaryQuery)->whereIn('action', ['customer.logout', 'portal.logout'])->count()],
        ];

        $collection = $items->getCollection();
        $actors = $this->resolveActors($collection);
        $tenants = $this->resolveTenants($collection);

        // Top IPs in range
        $topIps = (clone $summaryQuery)
            ->whereNotNull('ip_address')
            ->where('ip_address', '!=', '')
            ->selectRaw('ip_address, COUNT(*) as events')
            ->groupBy('ip_address')
            ->orderByDesc('events')
            ->limit(8)
            ->get()
            ->map(fn ($r) => ['ip_address' => $r->ip_address, 'events' => (int) $r->events])
            ->values()
            ->all();

        return ApiResponse::success(
            [
                'filters' => [
                    'from' => $from->toDateString(),
                    'to' => $to->toDateString(),
                    'event' => $event !== '' ? $event : null,
                    'realm' => $realm !== '' ? $realm : null,
                    'q' => $search !== '' ? $search : null,
                    'tenant_uuid' => $tenant?->uuid,
                ],
                'scope' => $tenant ? [
                    'mode' => 'tenant',
                    'uuid' => $tenant->uuid,
                    'slug' => $tenant->slug,
                    'legal_name' => $tenant->legal_name,
                ] : [
                    'mode' => 'platform',
                    'uuid' => null,
                    'slug' => null,
                    'legal_name' => null,
                ],
                'summary' => $summary,
                'by_realm' => $byRealm,
                'top_ips' => $topIps,
                'realms' => ['platform', 'staff', 'customer'],
                'events' => ['login', 'logout'],
                'sessions' => $collection->map(fn (AuditLog $log) => $this->transform($log, $actors, $tenants))->values(),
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

    public function show(int $id): JsonResponse
    {
        $log = AuditLog::query()
            ->where('id', $id)
            ->whereIn('action', self::AUTH_ACTIONS)
            ->firstOrFail();

        $actors = $this->resolveActors(collect([$log]));
        $tenants = $this->resolveTenants(collect([$log]));

        return ApiResponse::success($this->transform($log, $actors, $tenants, detailed: true));
    }

    /**
     * @param  \Illuminate\Support\Collection<int, AuditLog>  $logs
     * @return array<string, array{name: string, email?: string|null}>
     */
    protected function resolveActors($logs): array
    {
        $byType = [];
        foreach ($logs as $log) {
            if (! $log->actor_id) {
                continue;
            }
            $byType[$log->actor_type][] = (int) $log->actor_id;
        }

        $map = [];

        if (! empty($byType['platform_user'])) {
            foreach (PlatformUser::query()->whereIn('id', array_unique($byType['platform_user']))->get(['id', 'name', 'email']) as $u) {
                $map['platform_user:'.$u->id] = ['name' => $u->name, 'email' => $u->email];
            }
        }

        if (! empty($byType['staff_user'])) {
            foreach (StaffUser::query()->withoutGlobalScopes()->whereIn('id', array_unique($byType['staff_user']))->get(['id', 'name', 'email']) as $u) {
                $map['staff_user:'.$u->id] = ['name' => $u->name, 'email' => $u->email];
            }
        }

        if (! empty($byType['customer_user'])) {
            foreach (CustomerUser::query()->withoutGlobalScopes()->whereIn('id', array_unique($byType['customer_user']))->get(['id', 'name', 'email']) as $u) {
                $map['customer_user:'.$u->id] = ['name' => $u->name, 'email' => $u->email];
            }
        }

        return $map;
    }

    /**
     * @param  \Illuminate\Support\Collection<int, AuditLog>  $logs
     * @return array<int, array{uuid: string, slug: string, legal_name: string}>
     */
    protected function resolveTenants($logs): array
    {
        $ids = $logs->pluck('tenant_id')->filter()->unique()->values()->all();
        if ($ids === []) {
            return [];
        }

        return Tenant::query()
            ->whereIn('id', $ids)
            ->get(['id', 'uuid', 'slug', 'legal_name'])
            ->keyBy('id')
            ->map(fn (Tenant $t) => [
                'uuid' => $t->uuid,
                'slug' => $t->slug,
                'legal_name' => $t->legal_name,
            ])
            ->all();
    }

    /**
     * @param  array<string, array{name: string, email?: string|null}>  $actors
     * @param  array<int, array{uuid: string, slug: string, legal_name: string}>  $tenants
     */
    protected function transform(AuditLog $log, array $actors, array $tenants, bool $detailed = false): array
    {
        $actorKey = $log->actor_id ? $log->actor_type.':'.$log->actor_id : null;
        $actor = $actorKey && isset($actors[$actorKey]) ? $actors[$actorKey] : null;
        $tenant = $log->tenant_id && isset($tenants[$log->tenant_id]) ? $tenants[$log->tenant_id] : null;

        $isLogin = str_ends_with($log->action, '.login');
        $realm = explode('.', $log->action)[0] ?? 'unknown';
        if ($realm === 'portal') {
            $realm = 'customer';
        }

        $payload = [
            'id' => $log->id,
            'action' => $log->action,
            'event' => $isLogin ? 'login' : 'logout',
            'event_label' => $isLogin ? 'Login' : 'Logout',
            'realm' => $realm,
            'realm_label' => Str::of($realm)->title()->toString(),
            'actor_type' => $log->actor_type,
            'actor_id' => $log->actor_id,
            'actor_name' => $actor['name'] ?? null,
            'actor_email' => $actor['email'] ?? null,
            'tenant' => $tenant,
            'ip_address' => $log->ip_address,
            'user_agent' => $log->user_agent,
            'client' => $this->summarizeUserAgent($log->user_agent),
            'created_at' => optional($log->created_at)?->toIso8601String(),
        ];

        if ($detailed) {
            $payload['before'] = $log->before_json;
            $payload['after'] = $log->after_json;
        }

        return $payload;
    }

    protected function summarizeUserAgent(?string $ua): string
    {
        if (! $ua) {
            return 'Unknown client';
        }
        $uaLower = strtolower($ua);
        $browser = match (true) {
            str_contains($uaLower, 'edg/') => 'Edge',
            str_contains($uaLower, 'chrome/') && ! str_contains($uaLower, 'edg/') => 'Chrome',
            str_contains($uaLower, 'firefox/') => 'Firefox',
            str_contains($uaLower, 'safari/') && ! str_contains($uaLower, 'chrome/') => 'Safari',
            str_contains($uaLower, 'powershell') => 'PowerShell',
            str_contains($uaLower, 'curl/') => 'cURL',
            default => 'Browser',
        };
        $os = match (true) {
            str_contains($uaLower, 'windows') => 'Windows',
            str_contains($uaLower, 'mac os') || str_contains($uaLower, 'macintosh') => 'macOS',
            str_contains($uaLower, 'android') => 'Android',
            str_contains($uaLower, 'iphone') || str_contains($uaLower, 'ipad') => 'iOS',
            str_contains($uaLower, 'linux') => 'Linux',
            default => 'Unknown OS',
        };

        return "{$browser} · {$os}";
    }

    protected function parseDate(mixed $value, string $fallback): Carbon
    {
        if (is_string($value) && $value !== '') {
            try {
                return Carbon::parse($value);
            } catch (\Throwable) {
                // fall through
            }
        }

        return Carbon::parse($fallback);
    }

    protected function resolveTenantFilter(Request $request): ?Tenant
    {
        $uuid = $request->query('tenant_uuid');
        if (! is_string($uuid) || $uuid === '') {
            return null;
        }

        return Tenant::query()->where('uuid', $uuid)->first();
    }
}
