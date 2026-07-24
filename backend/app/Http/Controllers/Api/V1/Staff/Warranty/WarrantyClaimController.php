<?php

namespace App\Http\Controllers\Api\V1\Staff\Warranty;

use App\Domain\Crm\Models\Customer;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Organization\Models\Branch;
use App\Domain\Organization\Services\BranchContext;
use App\Domain\Organization\Services\NumberSeriesService;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Domain\Vehicle\Models\Vehicle;
use App\Domain\Warranty\Models\WarrantyClaim;
use App\Domain\Warranty\Models\WarrantyService;
use App\Domain\WorkOrder\Models\WorkOrder;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class WarrantyClaimController extends Controller
{
    private const STATUSES = ['draft', 'submitted', 'under_review', 'approved', 'rejected', 'closed'];

    private const PRIORITIES = ['low', 'normal', 'high', 'urgent'];

    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $priority = is_string($request->query('priority')) ? trim($request->query('priority')) : '';
        $branchUuid = is_string($request->query('branch_uuid')) ? trim($request->query('branch_uuid')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $dateFrom = is_string($request->query('date_from')) ? trim($request->query('date_from')) : '';
        $dateTo = is_string($request->query('date_to')) ? trim($request->query('date_to')) : '';

        $query = WarrantyClaim::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with([
                'branch' => fn ($q) => $q->withoutGlobalScopes(),
                'customer' => fn ($q) => $q->withoutGlobalScopes(),
                'vehicle' => fn ($q) => $q->withoutGlobalScopes(),
                'warrantyService' => fn ($q) => $q->withoutGlobalScopes(),
                'workOrder' => fn ($q) => $q->withoutGlobalScopes(),
            ])
            ->orderByDesc('claim_date')
            ->orderByDesc('id');

        if ($branchId = app(BranchContext::class)->id()) {
            $query->where('branch_id', $branchId);
        } elseif ($branchUuid !== '') {
            $branch = $this->findBranch($branchUuid, $tenantId);
            if ($branch) {
                $query->where('branch_id', $branch->id);
            } else {
                $query->whereRaw('1 = 0');
            }
        }

        if ($status !== '' && in_array($status, self::STATUSES, true)) {
            $query->where('status', $status);
        }
        if ($priority !== '' && in_array($priority, self::PRIORITIES, true)) {
            $query->where('priority', $priority);
        }
        if ($dateFrom !== '') {
            $query->whereDate('claim_date', '>=', $dateFrom);
        }
        if ($dateTo !== '') {
            $query->whereDate('claim_date', '<=', $dateTo);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($term, $tenantId) {
                $q->where('claim_number', 'like', $term)
                    ->orWhere('title', 'like', $term)
                    ->orWhere('reference_no', 'like', $term)
                    ->orWhereHas('customer', function ($cq) use ($term, $tenantId) {
                        $cq->withoutGlobalScopes()
                            ->where('tenant_id', $tenantId)
                            ->where(function ($inner) use ($term) {
                                $inner->where('display_name', 'like', $term)
                                    ->orWhere('phone', 'like', $term);
                            });
                    })
                    ->orWhereHas('vehicle', function ($vq) use ($term, $tenantId) {
                        $vq->withoutGlobalScopes()
                            ->where('tenant_id', $tenantId)
                            ->where('plate_no', 'like', $term);
                    });
            });
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $base = WarrantyClaim::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        if ($branchId = app(BranchContext::class)->id()) {
            $base->where('branch_id', $branchId);
        }

        $summary = [
            'total' => (clone $base)->count(),
            'draft' => (clone $base)->where('status', 'draft')->count(),
            'submitted' => (clone $base)->where('status', 'submitted')->count(),
            'under_review' => (clone $base)->where('status', 'under_review')->count(),
            'approved' => (clone $base)->where('status', 'approved')->count(),
            'rejected' => (clone $base)->where('status', 'rejected')->count(),
            'open_value' => (float) (clone $base)->whereIn('status', ['draft', 'submitted', 'under_review'])->sum('claimed_amount'),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (WarrantyClaim $c) => $this->transform($c))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'status' => $status !== '' ? $status : null,
                    'priority' => $priority !== '' ? $priority : null,
                    'branch_uuid' => $branchUuid !== '' ? $branchUuid : null,
                    'q' => $search !== '' ? $search : null,
                    'date_from' => $dateFrom !== '' ? $dateFrom : null,
                    'date_to' => $dateTo !== '' ? $dateTo : null,
                ],
            ]
        );
    }

    public function show(string $uuid, TenantContext $ctx): JsonResponse
    {
        $claim = $this->find($uuid, (int) $ctx->id());
        if (! $claim) {
            return ApiResponse::error('Warranty claim not found.', 'NOT_FOUND', 404);
        }

        return ApiResponse::success($this->transform($claim));
    }

    public function store(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $data = $this->validated($request);

        $branch = $this->findBranch($data['branch_uuid'], $tenantId);
        $customer = Customer::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $data['customer_uuid'])->first();
        if (! $branch || ! $customer) {
            return ApiResponse::error('Branch or customer not found.', 'NOT_FOUND', 404);
        }

        /** @var StaffUser|null $actor */
        $actor = $request->user();
        $status = $data['status'] ?? 'draft';

        $claim = WarrantyClaim::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'branch_id' => $branch->id,
            'claim_number' => app(NumberSeriesService::class)->allocate($tenantId, $branch->id, 'warranty_claim'),
            'customer_id' => $customer->id,
            'vehicle_id' => $this->resolveVehicleId($data['vehicle_uuid'] ?? null, $tenantId),
            'warranty_service_id' => $this->resolveWarrantyServiceId($data['warranty_service_uuid'] ?? null, $tenantId),
            'work_order_id' => $this->resolveWorkOrderId($data['work_order_uuid'] ?? null, $tenantId),
            'claim_date' => $data['claim_date'],
            'status' => $status,
            'priority' => $data['priority'] ?? 'normal',
            'title' => $data['title'],
            'issue_summary' => $data['issue_summary'] ?? null,
            'diagnosis' => $data['diagnosis'] ?? null,
            'resolution_notes' => $data['resolution_notes'] ?? null,
            'claimed_amount' => round((float) ($data['claimed_amount'] ?? 0), 2),
            'approved_amount' => isset($data['approved_amount']) ? round((float) $data['approved_amount'], 2) : null,
            'reference_no' => $data['reference_no'] ?? null,
            'reported_by_staff_user_id' => $actor?->id,
            'submitted_at' => in_array($status, ['submitted', 'under_review', 'approved', 'rejected', 'closed'], true) ? now() : null,
            'resolved_at' => in_array($status, ['approved', 'rejected', 'closed'], true) ? now() : null,
        ]);

        return ApiResponse::success($this->transform($this->find($claim->uuid, $tenantId)), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $claim = $this->find($uuid, $tenantId);
        if (! $claim) {
            return ApiResponse::error('Warranty claim not found.', 'NOT_FOUND', 404);
        }
        if (in_array($claim->status, ['closed'], true)) {
            return ApiResponse::error('Closed claims cannot be edited.', 'NOT_EDITABLE', 422);
        }

        $data = $this->validated($request, true);

        if (isset($data['branch_uuid'])) {
            $branch = $this->findBranch($data['branch_uuid'], $tenantId);
            if (! $branch) {
                return ApiResponse::error('Branch not found.', 'NOT_FOUND', 404);
            }
            $claim->branch_id = $branch->id;
        }

        if (isset($data['customer_uuid'])) {
            $customer = Customer::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)->where('uuid', $data['customer_uuid'])->first();
            if (! $customer) {
                return ApiResponse::error('Customer not found.', 'NOT_FOUND', 404);
            }
            $claim->customer_id = $customer->id;
        }

        if (array_key_exists('vehicle_uuid', $data)) {
            $claim->vehicle_id = $this->resolveVehicleId($data['vehicle_uuid'], $tenantId);
        }
        if (array_key_exists('warranty_service_uuid', $data)) {
            $claim->warranty_service_id = $this->resolveWarrantyServiceId($data['warranty_service_uuid'], $tenantId);
        }
        if (array_key_exists('work_order_uuid', $data)) {
            $claim->work_order_id = $this->resolveWorkOrderId($data['work_order_uuid'], $tenantId);
        }

        foreach (['claim_date', 'priority', 'title', 'status'] as $field) {
            if (array_key_exists($field, $data)) {
                $claim->{$field} = $data[$field];
            }
        }
        foreach (['issue_summary', 'diagnosis', 'resolution_notes', 'reference_no'] as $field) {
            if (array_key_exists($field, $data)) {
                $claim->{$field} = $data[$field];
            }
        }
        if (array_key_exists('claimed_amount', $data)) {
            $claim->claimed_amount = round((float) $data['claimed_amount'], 2);
        }
        if (array_key_exists('approved_amount', $data)) {
            $claim->approved_amount = $data['approved_amount'] !== null
                ? round((float) $data['approved_amount'], 2)
                : null;
        }

        $this->touchStatusTimestamps($claim);
        $claim->save();

        return ApiResponse::success($this->transform($this->find($claim->uuid, $tenantId)));
    }

    public function transition(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $claim = $this->find($uuid, $tenantId);
        if (! $claim) {
            return ApiResponse::error('Warranty claim not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'status' => ['required', Rule::in(self::STATUSES)],
            'resolution_notes' => ['nullable', 'string', 'max:5000'],
            'approved_amount' => ['nullable', 'numeric', 'min:0'],
            'diagnosis' => ['nullable', 'string', 'max:5000'],
        ]);

        $to = $data['status'];
        $from = $claim->status;
        $allowed = [
            'draft' => ['submitted', 'closed'],
            'submitted' => ['under_review', 'rejected', 'closed'],
            'under_review' => ['approved', 'rejected', 'closed'],
            'approved' => ['closed'],
            'rejected' => ['closed', 'under_review'],
            'closed' => [],
        ];

        if (! in_array($to, $allowed[$from] ?? [], true)) {
            return ApiResponse::error(
                "Cannot move claim from {$from} to {$to}.",
                'INVALID_TRANSITION',
                422
            );
        }

        $claim->status = $to;
        if (array_key_exists('resolution_notes', $data) && $data['resolution_notes'] !== null) {
            $claim->resolution_notes = $data['resolution_notes'];
        }
        if (array_key_exists('diagnosis', $data) && $data['diagnosis'] !== null) {
            $claim->diagnosis = $data['diagnosis'];
        }
        if (array_key_exists('approved_amount', $data)) {
            $claim->approved_amount = $data['approved_amount'] !== null
                ? round((float) $data['approved_amount'], 2)
                : null;
        }

        $this->touchStatusTimestamps($claim);
        $claim->save();

        return ApiResponse::success($this->transform($this->find($claim->uuid, $tenantId)));
    }

    public function destroy(string $uuid, TenantContext $ctx): JsonResponse
    {
        $claim = $this->find($uuid, (int) $ctx->id());
        if (! $claim) {
            return ApiResponse::error('Warranty claim not found.', 'NOT_FOUND', 404);
        }
        if ($claim->status !== 'draft') {
            return ApiResponse::error('Only draft claims can be deleted.', 'NOT_DELETABLE', 422);
        }

        $claim->delete();

        return ApiResponse::success(['deleted' => true]);
    }

    protected function validated(Request $request, bool $partial = false): array
    {
        $req = $partial ? 'sometimes' : 'required';

        return $request->validate([
            'branch_uuid' => [$req, 'uuid'],
            'customer_uuid' => [$req, 'uuid'],
            'vehicle_uuid' => ['nullable', 'uuid'],
            'warranty_service_uuid' => ['nullable', 'uuid'],
            'work_order_uuid' => ['nullable', 'uuid'],
            'claim_date' => [$req, 'date'],
            'status' => ['sometimes', Rule::in(self::STATUSES)],
            'priority' => ['sometimes', Rule::in(self::PRIORITIES)],
            'title' => [$req, 'string', 'max:200'],
            'issue_summary' => ['nullable', 'string', 'max:5000'],
            'diagnosis' => ['nullable', 'string', 'max:5000'],
            'resolution_notes' => ['nullable', 'string', 'max:5000'],
            'claimed_amount' => ['nullable', 'numeric', 'min:0'],
            'approved_amount' => ['nullable', 'numeric', 'min:0'],
            'reference_no' => ['nullable', 'string', 'max:100'],
        ]);
    }

    protected function touchStatusTimestamps(WarrantyClaim $claim): void
    {
        if (in_array($claim->status, ['submitted', 'under_review'], true) && ! $claim->submitted_at) {
            $claim->submitted_at = now();
        }
        if (in_array($claim->status, ['approved', 'rejected', 'closed'], true)) {
            $claim->resolved_at = now();
        }
    }

    protected function find(string $uuid, int $tenantId): ?WarrantyClaim
    {
        return WarrantyClaim::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->with([
                'branch' => fn ($q) => $q->withoutGlobalScopes(),
                'customer' => fn ($q) => $q->withoutGlobalScopes(),
                'vehicle' => fn ($q) => $q->withoutGlobalScopes(),
                'warrantyService' => fn ($q) => $q->withoutGlobalScopes(),
                'workOrder' => fn ($q) => $q->withoutGlobalScopes(),
                'reportedBy' => fn ($q) => $q->withoutGlobalScopes(),
            ])
            ->first();
    }

    protected function findBranch(string $uuid, int $tenantId): ?Branch
    {
        return Branch::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $uuid)->first();
    }

    protected function resolveVehicleId(?string $uuid, int $tenantId): ?int
    {
        if (! $uuid) {
            return null;
        }

        return Vehicle::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $uuid)->value('id');
    }

    protected function resolveWarrantyServiceId(?string $uuid, int $tenantId): ?int
    {
        if (! $uuid) {
            return null;
        }

        return WarrantyService::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $uuid)->value('id');
    }

    protected function resolveWorkOrderId(?string $uuid, int $tenantId): ?int
    {
        if (! $uuid) {
            return null;
        }

        return WorkOrder::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)->where('uuid', $uuid)->value('id');
    }

    protected function transform(WarrantyClaim $c): array
    {
        return [
            'uuid' => $c->uuid,
            'claim_number' => $c->claim_number,
            'claim_date' => $c->claim_date?->toDateString(),
            'status' => $c->status,
            'priority' => $c->priority,
            'title' => $c->title,
            'issue_summary' => $c->issue_summary,
            'diagnosis' => $c->diagnosis,
            'resolution_notes' => $c->resolution_notes,
            'claimed_amount' => $c->claimed_amount,
            'approved_amount' => $c->approved_amount,
            'reference_no' => $c->reference_no,
            'submitted_at' => $c->submitted_at?->toIso8601String(),
            'resolved_at' => $c->resolved_at?->toIso8601String(),
            'branch' => $c->branch ? [
                'uuid' => $c->branch->uuid,
                'code' => $c->branch->code,
                'name' => $c->branch->name,
            ] : null,
            'customer' => $c->customer ? [
                'uuid' => $c->customer->uuid,
                'display_name' => $c->customer->display_name,
                'phone' => $c->customer->phone,
                'email' => $c->customer->email,
            ] : null,
            'vehicle' => $c->vehicle ? [
                'uuid' => $c->vehicle->uuid,
                'plate_no' => $c->vehicle->plate_no,
                'make' => $c->vehicle->make,
                'model' => $c->vehicle->model,
            ] : null,
            'warranty_service' => $c->warrantyService ? [
                'uuid' => $c->warrantyService->uuid,
                'code' => $c->warrantyService->code,
                'name' => $c->warrantyService->name,
            ] : null,
            'work_order' => $c->workOrder ? [
                'uuid' => $c->workOrder->uuid,
                'wo_number' => $c->workOrder->wo_number,
            ] : null,
            'reported_by' => $c->reportedBy ? [
                'uuid' => $c->reportedBy->uuid,
                'name' => $c->reportedBy->name,
            ] : null,
        ];
    }
}
