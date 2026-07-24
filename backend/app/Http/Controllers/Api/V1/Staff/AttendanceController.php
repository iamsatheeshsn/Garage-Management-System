<?php

namespace App\Http\Controllers\Api\V1\Staff;

use App\Domain\Identity\Models\StaffUser;
use App\Domain\Organization\Models\Branch;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Domain\Workforce\Models\StaffAttendance;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class AttendanceController extends Controller
{
    private const STATUSES = ['present', 'absent', 'late', 'half_day', 'on_leave'];

    public function index(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = (int) $tenantContext->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $branchUuid = is_string($request->query('branch_uuid')) ? trim($request->query('branch_uuid')) : '';
        $staffUuid = is_string($request->query('staff_user_uuid')) ? trim($request->query('staff_user_uuid')) : '';
        $dateFrom = is_string($request->query('date_from')) ? trim($request->query('date_from')) : '';
        $dateTo = is_string($request->query('date_to')) ? trim($request->query('date_to')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';

        $query = StaffAttendance::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with([
                'branch' => fn ($q) => $q->withoutGlobalScopes(),
                'staffUser' => fn ($q) => $q->withoutGlobalScopes(),
            ])
            ->orderByDesc('attendance_date')
            ->orderByDesc('id');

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
            $query->whereDate('attendance_date', '>=', $dateFrom);
        }
        if ($dateTo !== '') {
            $query->whereDate('attendance_date', '<=', $dateTo);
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

        $base = StaffAttendance::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        if ($branchUuid !== '') {
            $branch = $this->findBranch($branchUuid, $tenantId);
            if ($branch) {
                $base->where('branch_id', $branch->id);
            }
        }
        if ($dateFrom !== '') {
            $base->whereDate('attendance_date', '>=', $dateFrom);
        }
        if ($dateTo !== '') {
            $base->whereDate('attendance_date', '<=', $dateTo);
        }

        $today = now()->toDateString();
        $summary = [
            'total' => (clone $base)->count(),
            'present' => (clone $base)->where('status', 'present')->count(),
            'absent' => (clone $base)->where('status', 'absent')->count(),
            'late' => (clone $base)->where('status', 'late')->count(),
            'on_leave' => (clone $base)->where('status', 'on_leave')->count(),
            'today' => (clone $base)->whereDate('attendance_date', $today)->count(),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (StaffAttendance $row) => $this->transform($row))->values(),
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
            'attendance_date' => ['required', 'date'],
            'status' => ['required', Rule::in(self::STATUSES)],
            'check_in_at' => ['nullable', 'date'],
            'check_out_at' => ['nullable', 'date', 'after_or_equal:check_in_at'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $branch = $this->findBranch($data['branch_uuid'], $tenantId);
        $staff = $this->findStaff($data['staff_user_uuid'], $tenantId);
        if (! $branch || ! $staff) {
            return ApiResponse::error('Branch or staff user not found.', 'NOT_FOUND', 404);
        }

        $exists = StaffAttendance::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('staff_user_id', $staff->id)
            ->whereDate('attendance_date', $data['attendance_date'])
            ->exists();

        if ($exists) {
            return ApiResponse::error(
                'Attendance already recorded for this staff member on that date.',
                'DUPLICATE_ATTENDANCE',
                422,
                ['attendance_date' => ['A record already exists for this date.']]
            );
        }

        /** @var StaffUser|null $actor */
        $actor = $request->user();

        $row = StaffAttendance::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'branch_id' => $branch->id,
            'staff_user_id' => $staff->id,
            'attendance_date' => $data['attendance_date'],
            'status' => $data['status'],
            'check_in_at' => $data['check_in_at'] ?? null,
            'check_out_at' => $data['check_out_at'] ?? null,
            'notes' => $data['notes'] ?? null,
            'recorded_by_staff_user_id' => $actor?->id,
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
        $row = $this->findAttendance($uuid, $tenantId);
        if (! $row) {
            return ApiResponse::error('Attendance record not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'branch_uuid' => ['sometimes', 'uuid'],
            'staff_user_uuid' => ['sometimes', 'uuid'],
            'attendance_date' => ['sometimes', 'date'],
            'status' => ['sometimes', Rule::in(self::STATUSES)],
            'check_in_at' => ['nullable', 'date'],
            'check_out_at' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        if (isset($data['branch_uuid'])) {
            $branch = $this->findBranch($data['branch_uuid'], $tenantId);
            if (! $branch) {
                return ApiResponse::error('Branch not found.', 'NOT_FOUND', 404);
            }
            $row->branch_id = $branch->id;
        }

        $staffId = $row->staff_user_id;
        if (isset($data['staff_user_uuid'])) {
            $staff = $this->findStaff($data['staff_user_uuid'], $tenantId);
            if (! $staff) {
                return ApiResponse::error('Staff user not found.', 'NOT_FOUND', 404);
            }
            $staffId = $staff->id;
            $row->staff_user_id = $staff->id;
        }

        if (isset($data['attendance_date'])) {
            $dup = StaffAttendance::query()
                ->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('staff_user_id', $staffId)
                ->whereDate('attendance_date', $data['attendance_date'])
                ->where('id', '!=', $row->id)
                ->exists();
            if ($dup) {
                return ApiResponse::error(
                    'Attendance already recorded for this staff member on that date.',
                    'DUPLICATE_ATTENDANCE',
                    422,
                    ['attendance_date' => ['A record already exists for this date.']]
                );
            }
            $row->attendance_date = $data['attendance_date'];
        }

        if (array_key_exists('status', $data)) {
            $row->status = $data['status'];
        }
        if (array_key_exists('check_in_at', $data)) {
            $row->check_in_at = $data['check_in_at'];
        }
        if (array_key_exists('check_out_at', $data)) {
            $row->check_out_at = $data['check_out_at'];
        }
        if (array_key_exists('notes', $data)) {
            $row->notes = $data['notes'];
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
        $row = $this->findAttendance($uuid, (int) $tenantContext->id());
        if (! $row) {
            return ApiResponse::error('Attendance record not found.', 'NOT_FOUND', 404);
        }
        $row->delete();

        return ApiResponse::success(['deleted' => true]);
    }

    protected function findAttendance(string $uuid, int $tenantId): ?StaffAttendance
    {
        return StaffAttendance::query()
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

    protected function transform(StaffAttendance $row): array
    {
        return [
            'uuid' => $row->uuid,
            'attendance_date' => $row->attendance_date?->toDateString(),
            'status' => $row->status,
            'check_in_at' => $row->check_in_at?->toIso8601String(),
            'check_out_at' => $row->check_out_at?->toIso8601String(),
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
