<?php

namespace App\Http\Controllers\Api\V1\Staff;

use App\Domain\Identity\Models\CustomerUser;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Shared\Models\AuditLog;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AuditLogController extends Controller
{
    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        [$from, $to] = $this->dateRange($request);

        $action = is_string($request->query('action')) ? trim($request->query('action')) : '';
        $actorType = is_string($request->query('actor_type')) ? trim($request->query('actor_type')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';

        $query = AuditLog::query()
            ->where('tenant_id', $tenantId)
            ->whereBetween('created_at', [$from, $to])
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if ($action !== '') {
            $query->where('action', $action);
        }

        if ($actorType !== '') {
            $query->where('actor_type', $actorType);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($term, $search) {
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
            });
        }

        $items = $query->paginate(min(max((int) $request->query('per_page', 10), 1), 100));

        $summaryQuery = AuditLog::query()
            ->where('tenant_id', $tenantId)
            ->whereBetween('created_at', [$from, $to]);

        $todayStart = now()->startOfDay();
        $loginActions = ['staff.login', 'customer.login', 'portal.login'];
        $permActions = [
            'staff.role_permissions_updated',
            'staff.user_roles_updated',
            'staff.user_created',
            'staff.user_updated',
            'staff.user_deactivated',
        ];

        $uniqueExpr = DB::connection()->getDriverName() === 'sqlite'
            ? "COUNT(DISTINCT (actor_type || ':' || actor_id))"
            : "COUNT(DISTINCT CONCAT(actor_type, ':', actor_id))";

        $summary = [
            'total' => (clone $summaryQuery)->count(),
            'today' => (clone $summaryQuery)->where('created_at', '>=', $todayStart)->count(),
            'logins' => (clone $summaryQuery)->whereIn('action', $loginActions)->count(),
            'logouts' => (clone $summaryQuery)->where('action', 'like', '%.logout')->count(),
            'permission_changes' => (clone $summaryQuery)->where(function ($q) use ($permActions) {
                $q->whereIn('action', $permActions)
                    ->orWhere('action', 'like', '%permission%')
                    ->orWhere('action', 'like', '%role%');
            })->count(),
            'unique_actors' => (int) ((clone $summaryQuery)
                ->whereNotNull('actor_id')
                ->selectRaw("{$uniqueExpr} as aggregate")
                ->value('aggregate') ?? 0),
            'staff_events' => (clone $summaryQuery)->where('actor_type', 'staff_user')->count(),
            'system_events' => (clone $summaryQuery)->where('actor_type', 'system')->count(),
        ];

        $actions = AuditLog::query()
            ->where('tenant_id', $tenantId)
            ->select('action')
            ->distinct()
            ->orderBy('action')
            ->pluck('action')
            ->values()
            ->all();

        $actorTypes = AuditLog::query()
            ->where('tenant_id', $tenantId)
            ->select('actor_type')
            ->distinct()
            ->orderBy('actor_type')
            ->pluck('actor_type')
            ->values()
            ->all();

        $collection = $items->getCollection();
        $actors = $this->resolveActors($collection);

        return ApiResponse::success(
            [
                'filters' => [
                    'from' => $from->toDateString(),
                    'to' => $to->toDateString(),
                    'action' => $action !== '' ? $action : null,
                    'actor_type' => $actorType !== '' ? $actorType : null,
                    'q' => $search !== '' ? $search : null,
                ],
                'summary' => $summary,
                'actions' => $actions,
                'actor_types' => $actorTypes,
                'logs' => $collection->map(fn (AuditLog $log) => $this->transform($log, $actors))->values(),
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

    public function show(int $id, TenantContext $ctx): JsonResponse
    {
        $log = AuditLog::query()
            ->where('tenant_id', (int) $ctx->id())
            ->where('id', $id)
            ->firstOrFail();

        $actors = $this->resolveActors(collect([$log]));

        return ApiResponse::success($this->transform($log, $actors, detailed: true));
    }

    /**
     * @return array{0: Carbon, 1: Carbon}
     */
    private function dateRange(Request $request): array
    {
        $to = $this->parseDate($request->query('to'), now()->toDateString())->endOfDay();
        $from = $this->parseDate($request->query('from'), now()->subDays(30)->toDateString())->startOfDay();

        if ($from->gt($to)) {
            return [$to->copy()->startOfDay(), $from->copy()->endOfDay()];
        }

        return [$from, $to];
    }

    private function parseDate(mixed $value, string $fallback): Carbon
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

    /**
     * @param  \Illuminate\Support\Collection<int, AuditLog>  $logs
     * @return array<string, array{name: string, email?: string|null}>
     */
    private function resolveActors($logs): array
    {
        $byType = [];
        foreach ($logs as $log) {
            if (! $log->actor_id) {
                continue;
            }
            $byType[$log->actor_type][] = (int) $log->actor_id;
        }

        $map = [];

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
     * @param  array<string, array{name: string, email?: string|null}>  $actors
     */
    private function transform(AuditLog $log, array $actors, bool $detailed = false): array
    {
        $actorKey = $log->actor_id ? $log->actor_type.':'.$log->actor_id : null;
        $actor = $actorKey && isset($actors[$actorKey]) ? $actors[$actorKey] : null;

        $entityLabel = null;
        if ($log->entity_type) {
            $entityLabel = class_basename(str_replace('\\\\', '\\', (string) $log->entity_type));
            if ($log->entity_id) {
                $entityLabel .= ' #'.$log->entity_id;
            }
        }

        $payload = [
            'id' => $log->id,
            'action' => $log->action,
            'action_label' => Str::of($log->action)->replace(['.', '_'], ' ')->title()->toString(),
            'actor_type' => $log->actor_type,
            'actor_id' => $log->actor_id,
            'actor_name' => $actor['name'] ?? ($log->actor_type === 'system' ? 'System' : null),
            'actor_email' => $actor['email'] ?? null,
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
}
