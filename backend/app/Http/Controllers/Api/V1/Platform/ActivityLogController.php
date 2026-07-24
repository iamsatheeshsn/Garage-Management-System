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

class ActivityLogController extends Controller
{
    /** Auth events belong on Login History — Activity focuses on operational changes. */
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

    public const PERM_ACTIONS = [
        'platform.role_permissions_updated',
        'platform.garage_role_template_permissions_updated',
        'staff.role_permissions_updated',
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

        $action = is_string($request->query('action')) ? trim($request->query('action')) : '';
        $domain = is_string($request->query('domain')) ? trim($request->query('domain')) : '';
        $category = is_string($request->query('category')) ? trim($request->query('category')) : '';
        $actorType = is_string($request->query('actor_type')) ? trim($request->query('actor_type')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $tenant = $this->resolveTenantFilter($request);

        $query = $this->baseActivityQuery($from, $to, $tenant)
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        $this->applyFilters($query, $action, $domain, $category, $actorType, $search);

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $summaryQuery = $this->baseActivityQuery($from, $to, $tenant);
        $todayStart = now()->startOfDay();

        $summary = [
            'total' => (clone $summaryQuery)->count(),
            'today' => (clone $summaryQuery)->where('created_at', '>=', $todayStart)->count(),
            'with_diff' => (clone $summaryQuery)->where(function ($q) {
                $q->whereNotNull('before_json')->orWhereNotNull('after_json');
            })->count(),
            'permission_changes' => (clone $summaryQuery)->whereIn('action', self::PERM_ACTIONS)->count(),
            'unique_actors' => (clone $summaryQuery)
                ->whereNotNull('actor_id')
                ->selectRaw('COUNT(DISTINCT CONCAT(actor_type, \':\', actor_id)) as aggregate')
                ->value('aggregate') ?? 0,
            'platform_events' => (clone $summaryQuery)->whereNull('tenant_id')->count(),
            'tenant_events' => (clone $summaryQuery)->whereNotNull('tenant_id')->count(),
        ];

        $byDomain = [
            [
                'domain' => 'platform',
                'label' => 'Platform',
                'count' => (clone $summaryQuery)->where('action', 'like', 'platform.%')->count(),
            ],
            [
                'domain' => 'staff',
                'label' => 'Staff',
                'count' => (clone $summaryQuery)->where('action', 'like', 'staff.%')->count(),
            ],
            [
                'domain' => 'customer',
                'label' => 'Customer',
                'count' => (clone $summaryQuery)->where(function ($q) {
                    $q->where('action', 'like', 'customer.%')
                        ->orWhere('action', 'like', 'portal.%');
                })->count(),
            ],
            [
                'domain' => 'other',
                'label' => 'Other',
                'count' => (clone $summaryQuery)->where(function ($q) {
                    $q->where('action', 'not like', 'platform.%')
                        ->where('action', 'not like', 'staff.%')
                        ->where('action', 'not like', 'customer.%')
                        ->where('action', 'not like', 'portal.%');
                })->count(),
            ],
        ];

        $topActions = (clone $summaryQuery)
            ->selectRaw('action, COUNT(*) as events')
            ->groupBy('action')
            ->orderByDesc('events')
            ->limit(8)
            ->get()
            ->map(fn ($row) => [
                'action' => $row->action,
                'label' => $this->actionLabel((string) $row->action),
                'events' => (int) $row->events,
            ])
            ->values()
            ->all();

        $trendDays = min(31, max(1, (int) $from->diffInDays($to) + 1));
        $trendStart = $to->copy()->subDays($trendDays - 1)->startOfDay();
        $trendRows = (clone $summaryQuery)
            ->where('created_at', '>=', $trendStart)
            ->selectRaw('DATE(created_at) as day, COUNT(*) as events')
            ->groupBy('day')
            ->orderBy('day')
            ->pluck('events', 'day');

        $daily = [];
        for ($d = $trendStart->copy(); $d->lte($to); $d->addDay()) {
            $key = $d->toDateString();
            $daily[] = [
                'date' => $key,
                'label' => $d->format('M j'),
                'events' => (int) ($trendRows[$key] ?? 0),
            ];
        }

        $actions = $this->baseActivityQuery($from, $to, $tenant)
            ->select('action')
            ->distinct()
            ->orderBy('action')
            ->pluck('action')
            ->values()
            ->all();

        $actorTypes = $this->baseActivityQuery($from, $to, $tenant)
            ->select('actor_type')
            ->distinct()
            ->orderBy('actor_type')
            ->pluck('actor_type')
            ->values()
            ->all();

        $collection = $items->getCollection();
        $actors = $this->resolveActors($collection);
        $tenants = $this->resolveTenants($collection);

        return ApiResponse::success(
            [
                'filters' => [
                    'from' => $from->toDateString(),
                    'to' => $to->toDateString(),
                    'action' => $action !== '' ? $action : null,
                    'domain' => $domain !== '' ? $domain : null,
                    'category' => $category !== '' ? $category : null,
                    'actor_type' => $actorType !== '' ? $actorType : null,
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
                'by_domain' => $byDomain,
                'top_actions' => $topActions,
                'daily' => $daily,
                'actions' => $actions,
                'actor_types' => $actorTypes,
                'categories' => ['permissions', 'updates', 'creates', 'deletes', 'other'],
                'domains' => ['platform', 'staff', 'customer', 'other'],
                'activities' => $collection->map(fn (AuditLog $log) => $this->transform($log, $actors, $tenants))->values(),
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
            ->whereNotIn('action', self::AUTH_ACTIONS)
            ->firstOrFail();

        $actors = $this->resolveActors(collect([$log]));
        $tenants = $this->resolveTenants(collect([$log]));

        return ApiResponse::success($this->transform($log, $actors, $tenants, detailed: true));
    }

    protected function baseActivityQuery(Carbon $from, Carbon $to, ?Tenant $tenant)
    {
        $query = AuditLog::query()
            ->whereNotIn('action', self::AUTH_ACTIONS)
            ->whereBetween('created_at', [$from, $to]);

        if ($tenant) {
            $query->where('tenant_id', $tenant->id);
        }

        return $query;
    }

    protected function applyFilters($query, string $action, string $domain, string $category, string $actorType, string $search): void
    {
        if ($action !== '') {
            $query->where('action', $action);
        }

        if ($domain === 'platform') {
            $query->where('action', 'like', 'platform.%');
        } elseif ($domain === 'staff') {
            $query->where('action', 'like', 'staff.%');
        } elseif ($domain === 'customer') {
            $query->where(function ($q) {
                $q->where('action', 'like', 'customer.%')
                    ->orWhere('action', 'like', 'portal.%');
            });
        } elseif ($domain === 'other') {
            $query->where(function ($q) {
                $q->where('action', 'not like', 'platform.%')
                    ->where('action', 'not like', 'staff.%')
                    ->where('action', 'not like', 'customer.%')
                    ->where('action', 'not like', 'portal.%');
            });
        }

        if ($category === 'permissions') {
            $query->whereIn('action', self::PERM_ACTIONS);
        } elseif ($category === 'updates') {
            $query->where(function ($q) {
                $q->where('action', 'like', '%update%')
                    ->orWhere('action', 'like', '%change%')
                    ->orWhere('action', 'like', '%edit%');
            })->whereNotIn('action', self::PERM_ACTIONS);
        } elseif ($category === 'creates') {
            $query->where(function ($q) {
                $q->where('action', 'like', '%create%')
                    ->orWhere('action', 'like', '%store%')
                    ->orWhere('action', 'like', '%provision%');
            });
        } elseif ($category === 'deletes') {
            $query->where(function ($q) {
                $q->where('action', 'like', '%delete%')
                    ->orWhere('action', 'like', '%remove%')
                    ->orWhere('action', 'like', '%suspend%');
            });
        } elseif ($category === 'other') {
            $query->whereNotIn('action', self::PERM_ACTIONS)
                ->where('action', 'not like', '%update%')
                ->where('action', 'not like', '%change%')
                ->where('action', 'not like', '%edit%')
                ->where('action', 'not like', '%create%')
                ->where('action', 'not like', '%store%')
                ->where('action', 'not like', '%provision%')
                ->where('action', 'not like', '%delete%')
                ->where('action', 'not like', '%remove%')
                ->where('action', 'not like', '%suspend%');
        }

        if ($actorType !== '') {
            $query->where('actor_type', $actorType);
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
                    ->orWhere('actor_type', 'like', $term)
                    ->orWhere('entity_type', 'like', $term)
                    ->orWhere('ip_address', 'like', $term)
                    ->orWhere('user_agent', 'like', $term);
                if (ctype_digit($search)) {
                    $q->orWhere('id', (int) $search)
                        ->orWhere('actor_id', (int) $search)
                        ->orWhere('entity_id', (int) $search);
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

        $entityLabel = null;
        if ($log->entity_type) {
            $entityLabel = class_basename(str_replace('\\\\', '\\', (string) $log->entity_type));
            if ($log->entity_id) {
                $entityLabel .= ' #'.$log->entity_id;
            }
        }

        $domain = explode('.', $log->action)[0] ?? 'other';
        if ($domain === 'portal') {
            $domain = 'customer';
        }
        if (! in_array($domain, ['platform', 'staff', 'customer'], true)) {
            $domain = 'other';
        }

        $payload = [
            'id' => $log->id,
            'action' => $log->action,
            'action_label' => $this->actionLabel($log->action),
            'category' => $this->categorize($log->action),
            'domain' => $domain,
            'domain_label' => Str::of($domain)->title()->toString(),
            'actor_type' => $log->actor_type,
            'actor_id' => $log->actor_id,
            'actor_name' => $actor['name'] ?? ($log->actor_type === 'system' ? 'System' : null),
            'actor_email' => $actor['email'] ?? null,
            'tenant' => $tenant,
            'entity_type' => $log->entity_type,
            'entity_id' => $log->entity_id,
            'entity_label' => $entityLabel,
            'ip_address' => $log->ip_address,
            'user_agent' => $log->user_agent,
            'created_at' => optional($log->created_at)?->toIso8601String(),
            'has_diff' => $log->before_json !== null || $log->after_json !== null,
        ];

        if ($detailed) {
            $payload['before'] = $log->before_json;
            $payload['after'] = $log->after_json;
        }

        return $payload;
    }

    protected function categorize(string $action): string
    {
        if (in_array($action, self::PERM_ACTIONS, true)) {
            return 'permissions';
        }
        if (Str::contains($action, ['update', 'change', 'edit'])) {
            return 'updates';
        }
        if (Str::contains($action, ['create', 'store', 'provision'])) {
            return 'creates';
        }
        if (Str::contains($action, ['delete', 'remove', 'suspend'])) {
            return 'deletes';
        }

        return 'other';
    }

    protected function actionLabel(string $action): string
    {
        return Str::of($action)->replace(['.', '_'], ' ')->title()->toString();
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
