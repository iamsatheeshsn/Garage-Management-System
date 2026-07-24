<?php

namespace App\Http\Controllers\Api\V1\Staff;

use App\Domain\Organization\Models\Branch;
use App\Domain\Organization\Models\BranchHoliday;
use App\Domain\Organization\Models\BranchWorkingHour;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class WorkingHoursController extends Controller
{
    /** Carbon weekday order: 0=Sunday … 6=Saturday */
    private const WEEKDAY_LABELS = [
        0 => 'Sunday',
        1 => 'Monday',
        2 => 'Tuesday',
        3 => 'Wednesday',
        4 => 'Thursday',
        5 => 'Friday',
        6 => 'Saturday',
    ];

    public function show(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = $tenantContext->id();
        $branch = $this->resolveBranch($request, $tenantId);

        $stored = BranchWorkingHour::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branch->id)
            ->get()
            ->keyBy('weekday');

        $hours = [];
        for ($weekday = 0; $weekday <= 6; $weekday++) {
            $row = $stored->get($weekday);
            if ($row) {
                $hours[] = $this->transformHour($row);
            } else {
                $hours[] = $this->defaultHour($weekday);
            }
        }

        // Display Monday → Sunday
        usort($hours, fn (array $a, array $b) => $this->displayOrder($a['weekday']) <=> $this->displayOrder($b['weekday']));

        $holidays = BranchHoliday::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branch->id)
            ->orderBy('holiday_date')
            ->get()
            ->map(fn (BranchHoliday $h) => $this->transformHoliday($h))
            ->values();

        $openDays = collect($hours)->where('is_open', true)->count();
        $upcomingHolidays = BranchHoliday::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branch->id)
            ->whereDate('holiday_date', '>=', now()->toDateString())
            ->count();

        return ApiResponse::success([
            'branch' => [
                'uuid' => $branch->uuid,
                'code' => $branch->code,
                'name' => $branch->name,
                'timezone' => $branch->timezone,
                'status' => $branch->status->value,
            ],
            'hours' => $hours,
            'holidays' => $holidays,
            'configured' => $stored->isNotEmpty(),
            'summary' => [
                'open_days' => $openDays,
                'closed_days' => 7 - $openDays,
                'holidays_total' => $holidays->count(),
                'holidays_upcoming' => $upcomingHolidays,
            ],
        ]);
    }

    public function update(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = $tenantContext->id();
        $data = $request->validate([
            'branch_uuid' => ['required', 'uuid'],
            'hours' => ['required', 'array', 'size:7'],
            'hours.*.weekday' => ['required', 'integer', 'between:0,6', 'distinct'],
            'hours.*.is_open' => ['required', 'boolean'],
            'hours.*.opens_at' => ['nullable', 'date_format:H:i'],
            'hours.*.closes_at' => ['nullable', 'date_format:H:i'],
        ]);

        $branch = Branch::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $data['branch_uuid'])
            ->firstOrFail();

        $normalized = [];
        foreach ($data['hours'] as $index => $day) {
            $isOpen = (bool) $day['is_open'];
            $opens = $day['opens_at'] ?? null;
            $closes = $day['closes_at'] ?? null;

            if ($isOpen) {
                if (! $opens || ! $closes) {
                    return ApiResponse::error(
                        'Open days require both opening and closing times.',
                        'VALIDATION_ERROR',
                        422,
                        ["hours.{$index}.opens_at" => ['Opening and closing times are required when the day is open.']],
                    );
                }
                if ($closes <= $opens) {
                    return ApiResponse::error(
                        'Closing time must be after opening time.',
                        'VALIDATION_ERROR',
                        422,
                        ["hours.{$index}.closes_at" => ['Closing time must be after opening time.']],
                    );
                }
            } else {
                $opens = null;
                $closes = null;
            }

            $normalized[] = [
                'weekday' => (int) $day['weekday'],
                'opens_at' => $opens,
                'closes_at' => $closes,
            ];
        }

        DB::transaction(function () use ($tenantId, $branch, $normalized) {
            foreach ($normalized as $day) {
                BranchWorkingHour::query()->withoutGlobalScopes()->updateOrCreate(
                    [
                        'tenant_id' => $tenantId,
                        'branch_id' => $branch->id,
                        'weekday' => $day['weekday'],
                    ],
                    [
                        'opens_at' => $day['opens_at'],
                        'closes_at' => $day['closes_at'],
                    ],
                );
            }
        });

        $request->merge(['branch_uuid' => $branch->uuid]);

        return $this->show($request, $tenantContext);
    }

    public function storeHoliday(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = $tenantContext->id();
        $data = $request->validate([
            'branch_uuid' => ['required', 'uuid'],
            'holiday_date' => ['required', 'date'],
            'name' => ['required', 'string', 'max:100'],
        ]);

        $branch = Branch::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $data['branch_uuid'])
            ->firstOrFail();

        $exists = BranchHoliday::query()
            ->withoutGlobalScopes()
            ->where('branch_id', $branch->id)
            ->whereDate('holiday_date', $data['holiday_date'])
            ->exists();

        if ($exists) {
            return ApiResponse::error(
                'A holiday already exists on this date for the selected branch.',
                'VALIDATION_ERROR',
                422,
                ['holiday_date' => ['This date is already marked as a holiday.']],
            );
        }

        $holiday = BranchHoliday::query()->withoutGlobalScopes()->create([
            'tenant_id' => $tenantId,
            'branch_id' => $branch->id,
            'holiday_date' => $data['holiday_date'],
            'name' => trim($data['name']),
        ]);

        return ApiResponse::success($this->transformHoliday($holiday), status: 201);
    }

    public function destroyHoliday(string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $holiday = BranchHoliday::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantContext->id())
            ->where('uuid', $uuid)
            ->firstOrFail();

        $holiday->delete();

        return ApiResponse::success(['uuid' => $uuid, 'deleted' => true]);
    }

    protected function resolveBranch(Request $request, int $tenantId): Branch
    {
        $uuid = is_string($request->query('branch_uuid')) ? trim($request->query('branch_uuid')) : '';

        $query = Branch::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->orderBy('name');

        if ($uuid !== '') {
            return (clone $query)->where('uuid', $uuid)->firstOrFail();
        }

        $branch = $query->first();
        if (! $branch) {
            abort(404, 'No branches found for this garage.');
        }

        return $branch;
    }

    protected function defaultHour(int $weekday): array
    {
        // Mon–Fri 09:00–18:00, Sat 09:00–13:00, Sun closed
        $isOpen = $weekday >= 1 && $weekday <= 5;
        $isSat = $weekday === 6;

        if ($isSat) {
            return [
                'weekday' => $weekday,
                'label' => self::WEEKDAY_LABELS[$weekday],
                'is_open' => true,
                'opens_at' => '09:00',
                'closes_at' => '13:00',
            ];
        }

        return [
            'weekday' => $weekday,
            'label' => self::WEEKDAY_LABELS[$weekday],
            'is_open' => $isOpen,
            'opens_at' => $isOpen ? '09:00' : null,
            'closes_at' => $isOpen ? '18:00' : null,
        ];
    }

    protected function transformHour(BranchWorkingHour $row): array
    {
        return [
            'weekday' => $row->weekday,
            'label' => self::WEEKDAY_LABELS[$row->weekday] ?? 'Day',
            'is_open' => $row->isOpen(),
            'opens_at' => $this->formatTime($row->opens_at),
            'closes_at' => $this->formatTime($row->closes_at),
        ];
    }

    protected function transformHoliday(BranchHoliday $holiday): array
    {
        $date = $holiday->holiday_date instanceof Carbon
            ? $holiday->holiday_date->toDateString()
            : (string) $holiday->holiday_date;

        return [
            'uuid' => $holiday->uuid,
            'holiday_date' => $date,
            'name' => $holiday->name,
            'is_past' => $date < now()->toDateString(),
        ];
    }

    protected function formatTime(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        if ($value instanceof Carbon) {
            return $value->format('H:i');
        }

        $str = (string) $value;
        if (preg_match('/^(\d{2}:\d{2})/', $str, $m)) {
            return $m[1];
        }

        return $str;
    }

    /** Monday-first display order */
    protected function displayOrder(int $weekday): int
    {
        return $weekday === 0 ? 7 : $weekday;
    }
}
