<?php

namespace App\Http\Controllers\Api\V1\Staff\Reporting;

use App\Domain\Identity\Models\StaffUser;
use App\Domain\Organization\Services\BranchContext;
use App\Domain\Reporting\Services\ReportingQueryService;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportController extends Controller
{
    public function dashboard(TenantContext $ctx): JsonResponse
    {
        $branchId = app(BranchContext::class)->id();

        return ApiResponse::success(
            app(ReportingQueryService::class)->dashboard((int) $ctx->id(), $branchId)
        );
    }

    public function workOrderAging(Request $request, TenantContext $ctx): JsonResponse
    {
        $branchId = app(BranchContext::class)->id();
        $limit = min(max((int) $request->query('limit', 100), 1), 500);

        return ApiResponse::success(
            app(ReportingQueryService::class)->workOrderAging((int) $ctx->id(), $branchId, $limit)
        );
    }

    public function sales(Request $request, TenantContext $ctx): JsonResponse
    {
        [$from, $to] = $this->dateRange($request);
        $branchId = app(BranchContext::class)->id();
        $advisorId = $this->resolveAdvisorId($request, (int) $ctx->id());

        return ApiResponse::success(
            app(ReportingQueryService::class)->sales((int) $ctx->id(), $branchId, $from, $to, $advisorId)
        );
    }

    public function customers(Request $request, TenantContext $ctx): JsonResponse
    {
        [$from, $to] = $this->dateRange($request);
        $branchId = app(BranchContext::class)->id();

        return ApiResponse::success(
            app(ReportingQueryService::class)->customers((int) $ctx->id(), $branchId, $from, $to)
        );
    }

    public function inventoryValuation(TenantContext $ctx): JsonResponse
    {
        $branchId = app(BranchContext::class)->id();

        return ApiResponse::success(
            app(ReportingQueryService::class)->inventoryValuation((int) $ctx->id(), $branchId)
        );
    }

    public function inventoryMovements(Request $request, TenantContext $ctx): JsonResponse
    {
        [$from, $to] = $this->dateRange($request);
        $branchId = app(BranchContext::class)->id();
        $type = $request->query('movement_type');
        $limit = min(max((int) $request->query('limit', 200), 1), 500);

        return ApiResponse::success(
            app(ReportingQueryService::class)->inventoryMovements(
                (int) $ctx->id(),
                $branchId,
                $from,
                $to,
                is_string($type) && $type !== '' ? $type : null,
                $limit
            )
        );
    }

    public function profitAndLoss(Request $request, TenantContext $ctx): JsonResponse
    {
        [$from, $to] = $this->dateRange($request);
        $branchId = app(BranchContext::class)->id();

        return ApiResponse::success(
            app(ReportingQueryService::class)->profitAndLoss((int) $ctx->id(), $branchId, $from, $to)
        );
    }

    public function export(Request $request, string $type, TenantContext $ctx): StreamedResponse|JsonResponse
    {
        $allowed = ['sales', 'customers', 'aging', 'valuation', 'movements', 'pnl'];
        if (! in_array($type, $allowed, true)) {
            return ApiResponse::error('Unknown export type.', 'INVALID_EXPORT', 422);
        }

        $svc = app(ReportingQueryService::class);
        $tenantId = (int) $ctx->id();
        $branchId = app(BranchContext::class)->id();
        [$from, $to] = $this->dateRange($request);

        $payload = match ($type) {
            'sales' => $svc->sales($tenantId, $branchId, $from, $to, $this->resolveAdvisorId($request, $tenantId)),
            'customers' => $svc->customers($tenantId, $branchId, $from, $to),
            'aging' => $svc->workOrderAging($tenantId, $branchId, 500),
            'valuation' => $svc->inventoryValuation($tenantId, $branchId),
            'movements' => $svc->inventoryMovements(
                $tenantId,
                $branchId,
                $from,
                $to,
                is_string($request->query('movement_type')) ? $request->query('movement_type') : null,
                500
            ),
            'pnl' => $svc->profitAndLoss($tenantId, $branchId, $from, $to),
        };

        $rows = $svc->csvRows($type, $payload);
        $filename = "gms-{$type}-".$from->toDateString().'-'.$to->toDateString().'.csv';

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            foreach ($rows as $row) {
                fputcsv($out, $row);
            }
            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /** @return array{0: Carbon, 1: Carbon} */
    private function dateRange(Request $request): array
    {
        $to = $request->query('to')
            ? Carbon::parse((string) $request->query('to'))->endOfDay()
            : now()->endOfDay();
        $from = $request->query('from')
            ? Carbon::parse((string) $request->query('from'))->startOfDay()
            : $to->copy()->subDays(29)->startOfDay();

        if ($from->gt($to)) {
            [$from, $to] = [$to->copy()->startOfDay(), $from->copy()->endOfDay()];
        }

        return [$from, $to];
    }

    private function resolveAdvisorId(Request $request, int $tenantId): ?int
    {
        $uuid = $request->query('advisor_uuid');
        if (! is_string($uuid) || $uuid === '') {
            return null;
        }

        $user = StaffUser::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->first();

        return $user?->id;
    }
}
