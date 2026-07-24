<?php

namespace App\Http\Controllers\Api\V1\Staff;

use App\Domain\Identity\Models\StaffUser;
use App\Domain\Organization\Models\Branch;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Domain\Workforce\Models\StaffShift;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ShiftController extends Controller
{
    private const STATUSES = ['scheduled', 'completed', 'cancelled', 'no_show'];

    public function index(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = (int) $tenantContext->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $branchUuid = is_string($request->query('branch_uuid')) ? trim($request->query('branch_uuid')) : '';
        $staffUuid = is_string($request->query('staff_user_uuid')) ? trim($request->query('staff_user_uuid')) : '';
        $dateFrom = is_string($request->query('date_from')) ? trim($request->query('date_from')) : '';
        $dateTo = is_string($request->query('date_to')) ? trim($request->query('date_to')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';

        $query = StaffShift::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with([
                'branch' => fn ($q) => $q->withoutGlobalScopes(),
                'staffUser' => fn ($q) => $q->withoutGlobalScopes(),
            ])
            ->orderByDesc('shift_date')
            ->orderBy('start_time');

        if ($status !== '' && in_array($status, self::STATUSES, true)) {
            $query->where('status', $status);
        }

        if ($branchUuid !== '') {
            $branch = $this->findBranch($branchUuid, $tenantId);
            if ($branch) {
                $query->where('branch_id', $branch->id);
            } else {
                $query->whereRaw('1 = 0');
            }
        }

        if ($staffUuid !== '') {
            $staff = $this->findStaff($staffUuid, $tenantId);
            if ($staff) {
                $query->where('staff_user_id', $staff->id);
            } else {
                $query->whereRaw('1 = 0');
            }
        }

        if ($dateFrom !== '') {
            $query->whereDate('shift_date', '>=', $dateFrom);
        }
        if ($dateTo !== '') {
            $query->whereDate('shift_date', '<=', $dateTo);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $query->whereHas('staffUser', function ($q) use ($term, $tenantId) {
                $q->withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->where(function ($inner) use ($term) {
                        $inner->where('name', 'like', $term)
                            ->orWhere('email', 'like', $term);
                    });
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $base = StaffShift::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        if ($branchUuid !== '') {
            $branch = $this->findBranch($branchUuid, $tenantId);
            if ($branch) {
                $base->where('branch_id', $branch->id);
            }
        }
        if ($dateFrom !== '') {
            $base->whereDate('shift_date', '>=', $dateFrom);
        }
        if ($dateTo !== '') {
            $base->whereDate('shift_date', '<=', $dateTo);
        }

        $today = now()->toDateString();
        $summary = [
            'total' => (clone $base)->count(),
            'scheduled' => (clone $base)->where('status', 'scheduled')->count(),
            'completed' => (clone $base)->where('status', 'completed')->count(),
            'cancelled' => (clone $base)->where('status', 'cancelled')->count(),
            'today' => (clone $base)->whereDate('shift_date', $today)->count(),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (StaffShift $row) => $this->transform($row))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'status' => $status !== '' ? $status : null,
                    'branch_uuid' => $branchUuid !== '' ? $branchUuid : null,
                    'staff_user_uuid' => $staffUuid !== '' ? $staffUuid : null,
                    'date_from' => $dateFrom !== '' ? $dateFrom : null,
                    'date_to' => $dateTo !== '' ? $dateTo : null,
                    'q' => $search !== '' ? $search : null,
                ],
            ]
        );
    }

    public function store(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = (int) $tenantContext->id();
        $data = $request->validate([
            'branch_uuid' => ['required', 'uuid'],
            'staff_user_uuid' => ['required', 'uuid'],
            'shift_date' => ['required', 'date'],
            'start_time' => ['required', 'date_format:H:i'],
            'end_time' => ['required', 'date_format:H:i', 'after:start_time'],
            'break_minutes' => ['nullable', 'integer', 'min:0', 'max:480'],
            'status' => ['sometimes', Rule::in(self::STATUSES)],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $branch = $this->findBranch($data['branch_uuid'], $tenantId);
        $staff = $this->findStaff($data['staff_user_uuid'], $tenantId);
        if (! $branch || ! $staff) {
            return ApiResponse::error('Branch or staff user not found.', 'NOT_FOUND', 404);
        }

        $row = StaffShift::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'branch_id' => $branch->id,
            'staff_user_id' => $staff->id,
            'shift_date' => $data['shift_date'],
            'start_time' => $data['start_time'],
            'end_time' => $data['end_time'],
            'break_minutes' => $data['break_minutes'] ?? 0,
            'status' => $data['status'] ?? 'scheduled',
            'notes' => $data['notes'] ?? null,
        ]);

        $row->load([
            'branch' => fn ($q) => $q->withoutGlobalScopes(),
            'staffUser' => fn ($q) => $q->withoutGlobalScopes(),
        ]);

        return ApiResponse::success($this->transform($row), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = (int) $tenantContext->id();
        $row = $this->findShift($uuid, $tenantId);
        if (! $row) {
            return ApiResponse::error('Shift not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'branch_uuid' => ['sometimes', 'uuid'],
            'staff_user_uuid' => ['sometimes', 'uuid'],
            'shift_date' => ['sometimes', 'date'],
            'start_time' => ['sometimes', 'date_format:H:i'],
            'end_time' => ['sometimes', 'date_format:H:i'],
            'break_minutes' => ['nullable', 'integer', 'min:0', 'max:480'],
            'status' => ['sometimes', Rule::in(self::STATUSES)],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        if (isset($data['branch_uuid'])) {
            $branch = $this->findBranch($data['branch_uuid'], $tenantId);
            if (! $branch) {
                return ApiResponse::error('Branch not found.', 'NOT_FOUND', 404);
            }
            $row->branch_id = $branch->id;
        }

        if (isset($data['staff_user_uuid'])) {
            $staff = $this->findStaff($data['staff_user_uuid'], $tenantId);
            if (! $staff) {
                return ApiResponse::error('Staff user not found.', 'NOT_FOUND', 404);
            }
            $row->staff_user_id = $staff->id;
        }

        if (isset($data['shift_date'])) {
            $row->shift_date = $data['shift_date'];
        }
        if (isset($data['start_time'])) {
            $row->start_time = $data['start_time'];
        }
        if (isset($data['end_time'])) {
            $row->end_time = $data['end_time'];
        }
        if (array_key_exists('break_minutes', $data)) {
            $row->break_minutes = $data['break_minutes'] ?? 0;
        }
        if (isset($data['status'])) {
            $row->status = $data['status'];
        }
        if (array_key_exists('notes', $data)) {
            $row->notes = $data['notes'];
        }

        $start = substr((string) $row->start_time, 0, 5);
        $end = substr((string) $row->end_time, 0, 5);
        if ($end <= $start) {
            return ApiResponse::error(
                'End time must be after start time.',
                'VALIDATION_ERROR',
                422,
                ['end_time' => ['End time must be after start time.']]
            );
        }

        $row->save();
        $row->load([
            'branch' => fn ($q) => $q->withoutGlobalScopes(),
            'staffUser' => fn ($q) => $q->withoutGlobalScopes(),
        ]);

        return ApiResponse::success($this->transform($row));
    }

    public function destroy(string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $row = $this->findShift($uuid, (int) $tenantContext->id());
        if (! $row) {
            return ApiResponse::error('Shift not found.', 'NOT_FOUND', 404);
        }
        $row->delete();

        return ApiResponse::success(['deleted' => true]);
    }

    protected function findShift(string $uuid, int $tenantId): ?StaffShift
    {
        return StaffShift::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->with([
                'branch' => fn ($q) => $q->withoutGlobalScopes(),
                'staffUser' => fn ($q) => $q->withoutGlobalScopes(),
            ])
            ->first();
    }

    protected function findBranch(string $uuid, int $tenantId): ?Branch
    {
        return Branch::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->first();
    }

    protected function findStaff(string $uuid, int $tenantId): ?StaffUser
    {
        return StaffUser::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->first();
    }

    protected function transform(StaffShift $row): array
    {
        $start = is_string($row->start_time) ? substr($row->start_time, 0, 5) : $row->start_time;
        $end = is_string($row->end_time) ? substr($row->end_time, 0, 5) : $row->end_time;

        return [
            'uuid' => $row->uuid,
            'shift_date' => $row->shift_date?->toDateString(),
            'start_time' => $start,
            'end_time' => $end,
            'break_minutes' => (int) $row->break_minutes,
            'status' => $row->status,
            'notes' => $row->notes,
            'branch' => $row->branch ? [
                'uuid' => $row->branch->uuid,
                'code' => $row->branch->code,
                'name' => $row->branch->name,
            ] : null,
            'staff_user' => $row->staffUser ? [
                'uuid' => $row->staffUser->uuid,
                'name' => $row->staffUser->name,
                'email' => $row->staffUser->email,
            ] : null,
        ];
    }
}
