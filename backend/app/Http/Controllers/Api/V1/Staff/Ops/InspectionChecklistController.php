<?php

namespace App\Http\Controllers\Api\V1\Staff\Ops;

use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Domain\WorkOrder\Enums\WorkOrderStatus;
use App\Domain\WorkOrder\Models\InspectionTemplate;
use App\Domain\WorkOrder\Models\WorkOrder;
use App\Domain\WorkOrder\Models\WorkOrderInspection;
use App\Domain\Workflow\Services\GarageWorkflowEngine;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class InspectionChecklistController extends Controller
{
    /** @return list<array{code: string, label: string}> */
    public static function defaultItems(): array
    {
        return [
            ['code' => 'exterior', 'label' => 'Exterior body condition'],
            ['code' => 'lights', 'label' => 'Lights & indicators'],
            ['code' => 'tires', 'label' => 'Tyres & wheels'],
            ['code' => 'brakes', 'label' => 'Brakes / pedal feel'],
            ['code' => 'engine', 'label' => 'Engine bay / fluids'],
            ['code' => 'battery', 'label' => 'Battery & charging'],
            ['code' => 'undercarriage', 'label' => 'Undercarriage leaks'],
            ['code' => 'interior', 'label' => 'Interior / belongings'],
            ['code' => 'odometer', 'label' => 'Odometer reading verified'],
            ['code' => 'fuel', 'label' => 'Fuel level noted'],
        ];
    }

    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $this->ensureDefaults($tenantId);

        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';

        $q = InspectionTemplate::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->orderBy('sort_order')
            ->orderBy('name');

        if ($status === 'active') {
            $q->where('is_active', true);
        } elseif ($status === 'inactive') {
            $q->where('is_active', false);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $q->where(function ($query) use ($term) {
                $query->where('name', 'like', $term)
                    ->orWhere('code', 'like', $term)
                    ->orWhere('description', 'like', $term);
            });
        }

        $items = $q->paginate(min((int) $request->query('per_page', 10), 100));

        $base = InspectionTemplate::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        $woBase = WorkOrder::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        if ($branchId = app(\App\Domain\Organization\Services\BranchContext::class)->id()) {
            $woBase->where('branch_id', $branchId);
        }

        $summary = [
            'templates' => (clone $base)->count(),
            'active' => (clone $base)->where('is_active', true)->count(),
            'inactive' => (clone $base)->where('is_active', false)->count(),
            'awaiting_inspection' => (clone $woBase)->whereIn('status', [
                WorkOrderStatus::Draft->value,
                WorkOrderStatus::CheckedIn->value,
                WorkOrderStatus::Inspection->value,
            ])->count(),
            'completed_today' => (clone $woBase)
                ->whereNotNull('inspection_completed_at')
                ->whereDate('inspection_completed_at', now()->toDateString())
                ->count(),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (InspectionTemplate $t) => $this->transform($t))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
            ]
        );
    }

    public function store(Request $request, TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $data = $this->validated($request);

        $row = InspectionTemplate::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'name' => $data['name'],
            'code' => $data['code'] ?? null,
            'description' => $data['description'] ?? null,
            'items_json' => $data['items'],
            'is_active' => $data['is_active'] ?? true,
            'sort_order' => $data['sort_order'] ?? 0,
        ]);

        return ApiResponse::success($this->transform($row), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $ctx): JsonResponse
    {
        $row = $this->find($uuid, (int) $ctx->id());
        if (! $row) {
            return ApiResponse::error('Checklist template not found.', 'NOT_FOUND', 404);
        }

        $data = $this->validated($request, $row->id);
        $row->fill([
            'name' => $data['name'],
            'code' => $data['code'] ?? null,
            'description' => $data['description'] ?? null,
            'items_json' => $data['items'],
            'is_active' => $data['is_active'] ?? $row->is_active,
            'sort_order' => $data['sort_order'] ?? $row->sort_order,
        ])->save();

        return ApiResponse::success($this->transform($row->fresh()));
    }

    public function destroy(string $uuid, TenantContext $ctx): JsonResponse
    {
        $row = $this->find($uuid, (int) $ctx->id());
        if (! $row) {
            return ApiResponse::error('Checklist template not found.', 'NOT_FOUND', 404);
        }
        $row->delete();

        return ApiResponse::success(['uuid' => $uuid, 'deleted' => true]);
    }

    public function queue(TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $q = WorkOrder::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->whereIn('status', [
                WorkOrderStatus::Draft->value,
                WorkOrderStatus::CheckedIn->value,
                WorkOrderStatus::Inspection->value,
            ])
            ->with([
                'customer' => fn ($rel) => $rel->withoutGlobalScopes(),
                'vehicle' => fn ($rel) => $rel->withoutGlobalScopes(),
                'inspections' => fn ($rel) => $rel->withoutGlobalScopes(),
            ])
            ->orderByDesc('id')
            ->limit(50);

        if ($branchId = app(\App\Domain\Organization\Services\BranchContext::class)->id()) {
            $q->where('branch_id', $branchId);
        }

        $rows = $q->get()->map(fn (WorkOrder $wo) => [
            'uuid' => $wo->uuid,
            'wo_number' => $wo->wo_number,
            'status' => $wo->status->value,
            'priority' => $wo->priority,
            'complaint' => $wo->complaint,
            'inspection_notes' => $wo->inspection_notes,
            'customer' => $wo->customer ? [
                'uuid' => $wo->customer->uuid,
                'display_name' => $wo->customer->display_name,
            ] : null,
            'vehicle' => $wo->vehicle ? [
                'uuid' => $wo->vehicle->uuid,
                'plate_no' => $wo->vehicle->plate_no,
                'make' => $wo->vehicle->make ?? null,
                'model' => $wo->vehicle->model ?? null,
            ] : null,
            'checklist_count' => $wo->inspections->count(),
            'actions' => app(GarageWorkflowEngine::class)->availableActions($wo),
        ]);

        return ApiResponse::success($rows->values());
    }

    public function recent(TenantContext $ctx): JsonResponse
    {
        $tenantId = (int) $ctx->id();
        $q = WorkOrder::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->whereNotNull('inspection_completed_at')
            ->with([
                'customer' => fn ($rel) => $rel->withoutGlobalScopes(),
                'vehicle' => fn ($rel) => $rel->withoutGlobalScopes(),
                'inspections' => fn ($rel) => $rel->withoutGlobalScopes(),
            ])
            ->orderByDesc('inspection_completed_at')
            ->limit(20);

        if ($branchId = app(\App\Domain\Organization\Services\BranchContext::class)->id()) {
            $q->where('branch_id', $branchId);
        }

        $rows = $q->get()->map(fn (WorkOrder $wo) => [
            'uuid' => $wo->uuid,
            'wo_number' => $wo->wo_number,
            'status' => $wo->status->value,
            'inspection_completed_at' => $wo->inspection_completed_at?->toIso8601String(),
            'inspection_notes' => $wo->inspection_notes,
            'customer' => $wo->customer?->display_name,
            'vehicle' => $wo->vehicle?->plate_no,
            'items' => $wo->inspections->map(fn (WorkOrderInspection $i) => [
                'label' => $i->label,
                'result' => $i->result,
                'notes' => $i->notes,
            ])->values(),
            'attention_count' => $wo->inspections->whereIn('result', ['attention', 'fail'])->count(),
        ]);

        return ApiResponse::success($rows->values());
    }

    protected function validated(Request $request, ?int $ignoreId = null): array
    {
        $tenantId = (int) app(TenantContext::class)->id();

        return $request->validate([
            'name' => [
                'required',
                'string',
                'max:120',
                Rule::unique('inspection_templates', 'name')
                    ->where(fn ($q) => $q->where('tenant_id', $tenantId)->whereNull('deleted_at'))
                    ->ignore($ignoreId),
            ],
            'code' => ['nullable', 'string', 'max:40'],
            'description' => ['nullable', 'string'],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.label' => ['required', 'string', 'max:200'],
            'items.*.code' => ['nullable', 'string', 'max:60'],
        ]);
    }

    protected function find(string $uuid, int $tenantId): ?InspectionTemplate
    {
        return InspectionTemplate::query()->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->first();
    }

    protected function ensureDefaults(int $tenantId): void
    {
        if (InspectionTemplate::query()->withoutGlobalScopes()->where('tenant_id', $tenantId)->exists()) {
            return;
        }

        InspectionTemplate::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'name' => 'Standard intake checklist',
            'code' => 'INTAKE',
            'description' => 'Default multi-point inspection used at vehicle check-in.',
            'items_json' => self::defaultItems(),
            'is_active' => true,
            'sort_order' => 0,
        ]);

        InspectionTemplate::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'name' => 'Quick safety check',
            'code' => 'SAFETY',
            'description' => 'Short safety-focused pass before road test or delivery.',
            'items_json' => [
                ['code' => 'brakes', 'label' => 'Brakes'],
                ['code' => 'steering', 'label' => 'Steering'],
                ['code' => 'lights', 'label' => 'Lights'],
                ['code' => 'tires', 'label' => 'Tyres'],
                ['code' => 'wipers', 'label' => 'Wipers & washers'],
            ],
            'is_active' => true,
            'sort_order' => 1,
        ]);
    }

    protected function transform(InspectionTemplate $t): array
    {
        $items = is_array($t->items_json) ? $t->items_json : [];

        return [
            'uuid' => $t->uuid,
            'name' => $t->name,
            'code' => $t->code,
            'description' => $t->description,
            'is_active' => (bool) $t->is_active,
            'sort_order' => (int) $t->sort_order,
            'item_count' => count($items),
            'items' => collect($items)->map(fn ($i) => [
                'code' => $i['code'] ?? null,
                'label' => $i['label'] ?? '',
            ])->values(),
            'updated_at' => $t->updated_at?->toIso8601String(),
        ];
    }
}
