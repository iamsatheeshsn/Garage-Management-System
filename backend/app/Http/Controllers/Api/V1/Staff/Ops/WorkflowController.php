<?php

namespace App\Http\Controllers\Api\V1\Staff\Ops;

use App\Domain\Billing\Models\Invoice;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Organization\Services\BranchContext;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Domain\WorkOrder\Models\WorkOrder;
use App\Domain\Workflow\Services\GarageWorkflowEngine;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class WorkflowController extends Controller
{
    public function stages(): JsonResponse
    {
        return ApiResponse::success(app(GarageWorkflowEngine::class)->stageCatalog());
    }

    public function board(TenantContext $ctx): JsonResponse
    {
        $branchId = app(BranchContext::class)->id();

        return ApiResponse::success(
            app(GarageWorkflowEngine::class)->board((int) $ctx->id(), $branchId)
        );
    }

    public function show(string $uuid, TenantContext $ctx): JsonResponse
    {
        $wo = WorkOrder::query()->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())
            ->where('uuid', $uuid)
            ->with(['customer', 'vehicle', 'lines', 'inspections', 'statusHistory'])
            ->first();

        if (! $wo) {
            return ApiResponse::error('Work order not found.', 'NOT_FOUND', 404);
        }

        return ApiResponse::success(app(GarageWorkflowEngine::class)->snapshot($wo));
    }

    public function action(Request $request, string $uuid, string $action, TenantContext $ctx): JsonResponse
    {
        $wo = WorkOrder::query()->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())
            ->where('uuid', $uuid)
            ->with(['lines', 'customer', 'vehicle', 'inspections'])
            ->first();

        if (! $wo) {
            return ApiResponse::error('Work order not found.', 'NOT_FOUND', 404);
        }

        /** @var StaffUser $user */
        $user = $request->user();
        $payload = $request->all();

        $result = app(GarageWorkflowEngine::class)->runAction($wo, $action, $user, $payload);
        if ($result instanceof JsonResponse) {
            return $result;
        }

        if ($result instanceof Invoice) {
            return ApiResponse::success([
                'invoice' => [
                    'uuid' => $result->uuid,
                    'invoice_number' => $result->invoice_number,
                    'status' => $result->status,
                    'total' => $result->total,
                    'amount_due' => $result->amount_due,
                ],
                'workflow' => app(GarageWorkflowEngine::class)->snapshot(
                    $wo->fresh(['customer', 'vehicle', 'lines', 'inspections'])
                ),
            ], status: 201);
        }

        return ApiResponse::success(
            app(GarageWorkflowEngine::class)->snapshot($result)
        );
    }
}
