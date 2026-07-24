<?php

namespace App\Http\Controllers\Api\V1\Staff\Crm;

use App\Domain\Shared\Contracts\FileStoragePort;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Domain\Vehicle\Models\Vehicle;
use App\Domain\Vehicle\Models\VehicleDocument;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class VehicleDocumentController extends Controller
{
    public function index(Request $request, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = (int) $tenantContext->id();
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $docType = is_string($request->query('doc_type')) ? trim($request->query('doc_type')) : '';
        $expiry = is_string($request->query('expiry')) ? trim($request->query('expiry')) : '';
        $vehicleUuid = is_string($request->query('vehicle_uuid')) ? trim($request->query('vehicle_uuid')) : '';

        $query = VehicleDocument::query()
            ->withoutGlobalScopes()
            ->with([
                'vehicle' => fn ($q) => $q->withoutGlobalScopes()->with(['customer' => fn ($c) => $c->withoutGlobalScopes()]),
            ])
            ->where('tenant_id', $tenantId)
            ->orderByDesc('id');

        $vehicleId = null;
        if ($vehicleUuid !== '') {
            $vehicle = Vehicle::query()
                ->withoutGlobalScope(\App\Domain\Tenancy\Scopes\TenantScope::class)
                ->where('tenant_id', $tenantId)
                ->where('uuid', $vehicleUuid)
                ->first();
            if (! $vehicle) {
                return ApiResponse::success([], [
                    'current_page' => 1,
                    'last_page' => 1,
                    'total' => 0,
                    'per_page' => min((int) $request->query('per_page', 10), 100),
                    'summary' => $this->emptySummary(),
                    'filters' => [
                        'vehicle_uuid' => $vehicleUuid,
                        'doc_type' => $docType !== '' ? $docType : null,
                        'expiry' => $expiry !== '' ? $expiry : null,
                        'q' => $search !== '' ? $search : null,
                    ],
                ]);
            }
            $vehicleId = $vehicle->id;
            $query->where('vehicle_id', $vehicle->id);
        }

        if ($docType !== '' && in_array($docType, VehicleDocument::TYPES, true)) {
            $query->where('doc_type', $docType);
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($term) {
                $q->where('title', 'like', $term)
                    ->orWhere('document_number', 'like', $term)
                    ->orWhere('original_name', 'like', $term)
                    ->orWhere('notes', 'like', $term)
                    ->orWhereHas('vehicle', function ($vq) use ($term) {
                        $vq->withoutGlobalScopes()
                            ->where(function ($inner) use ($term) {
                                $inner->where('plate_no', 'like', $term)
                                    ->orWhere('plate_no_normalized', 'like', $term);
                            });
                    });
            });
        }

        $today = now()->startOfDay();
        $soon = $today->copy()->addDays(30);
        if ($expiry === 'expired') {
            $query->whereNotNull('expires_on')->whereDate('expires_on', '<', $today);
        } elseif ($expiry === 'expiring') {
            $query->whereNotNull('expires_on')
                ->whereDate('expires_on', '>=', $today)
                ->whereDate('expires_on', '<=', $soon);
        } elseif ($expiry === 'valid') {
            $query->where(function ($q) use ($soon) {
                $q->whereNull('expires_on')
                    ->orWhereDate('expires_on', '>', $soon);
            });
        } elseif ($expiry === 'none') {
            $query->whereNull('expires_on');
        }

        $items = $query->paginate(min((int) $request->query('per_page', 10), 100));

        $base = VehicleDocument::query()->withoutGlobalScopes()->where('tenant_id', $tenantId);
        if ($vehicleId !== null) {
            $base->where('vehicle_id', $vehicleId);
        }

        $summary = [
            'total' => (clone $base)->count(),
            'expired' => (clone $base)->whereNotNull('expires_on')->whereDate('expires_on', '<', $today)->count(),
            'expiring' => (clone $base)->whereNotNull('expires_on')
                ->whereDate('expires_on', '>=', $today)
                ->whereDate('expires_on', '<=', $soon)
                ->count(),
            'valid' => (clone $base)->where(function ($q) use ($soon) {
                $q->whereNull('expires_on')->orWhereDate('expires_on', '>', $soon);
            })->count(),
        ];

        return ApiResponse::success(
            $items->getCollection()->map(fn (VehicleDocument $d) => $this->transform($d))->values(),
            [
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
                'per_page' => $items->perPage(),
                'summary' => $summary,
                'filters' => [
                    'vehicle_uuid' => $vehicleUuid !== '' ? $vehicleUuid : null,
                    'doc_type' => $docType !== '' ? $docType : null,
                    'expiry' => $expiry !== '' ? $expiry : null,
                    'q' => $search !== '' ? $search : null,
                ],
            ]
        );
    }

    public function store(Request $request, TenantContext $tenantContext, FileStoragePort $storage): JsonResponse
    {
        $tenantId = (int) $tenantContext->id();
        $data = $request->validate([
            'vehicle_uuid' => ['required', 'uuid'],
            'doc_type' => ['required', Rule::in(VehicleDocument::TYPES)],
            'title' => ['required', 'string', 'max:150'],
            'document_number' => ['nullable', 'string', 'max:100'],
            'issued_on' => ['nullable', 'date'],
            'expires_on' => ['nullable', 'date'],
            'notes' => ['nullable', 'string'],
            'file' => ['required', 'file', 'max:10240', 'mimes:pdf,jpg,jpeg,png,webp,doc,docx'],
        ]);

        $vehicle = Vehicle::query()
            ->withoutGlobalScope(\App\Domain\Tenancy\Scopes\TenantScope::class)
            ->where('tenant_id', $tenantId)
            ->where('uuid', $data['vehicle_uuid'])
            ->first();

        if (! $vehicle) {
            return ApiResponse::error('Vehicle not found.', 'NOT_FOUND', 404);
        }

        $file = $request->file('file');
        $path = $storage->store($tenantId, $file, null, 'vehicle-documents');

        $user = $request->user();
        $staffId = $user && method_exists($user, 'getKey') ? $user->getKey() : null;

        $doc = VehicleDocument::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenantId,
            'vehicle_id' => $vehicle->id,
            'doc_type' => $data['doc_type'],
            'title' => trim($data['title']),
            'document_number' => isset($data['document_number']) ? (trim((string) $data['document_number']) ?: null) : null,
            'issued_on' => $data['issued_on'] ?? null,
            'expires_on' => $data['expires_on'] ?? null,
            'notes' => isset($data['notes']) ? (trim((string) $data['notes']) ?: null) : null,
            'disk' => config('gms.storage.disk', 'local'),
            'path' => $path,
            'original_name' => $file->getClientOriginalName(),
            'mime_type' => $file->getMimeType() ?: 'application/octet-stream',
            'size_bytes' => $file->getSize() ?: 0,
            'uploaded_by_staff_user_id' => is_numeric($staffId) ? (int) $staffId : null,
        ]);

        $doc->load([
            'vehicle' => fn ($q) => $q->withoutGlobalScopes()->with(['customer' => fn ($c) => $c->withoutGlobalScopes()]),
        ]);

        return ApiResponse::success($this->transform($doc), status: 201);
    }

    public function update(Request $request, string $uuid, TenantContext $tenantContext): JsonResponse
    {
        $tenantId = (int) $tenantContext->id();
        $doc = VehicleDocument::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('uuid', $uuid)
            ->first();

        if (! $doc) {
            return ApiResponse::error('Document not found.', 'NOT_FOUND', 404);
        }

        $data = $request->validate([
            'doc_type' => ['sometimes', Rule::in(VehicleDocument::TYPES)],
            'title' => ['sometimes', 'string', 'max:150'],
            'document_number' => ['nullable', 'string', 'max:100'],
            'issued_on' => ['nullable', 'date'],
            'expires_on' => ['nullable', 'date'],
            'notes' => ['nullable', 'string'],
        ]);

        if (isset($data['title'])) {
            $data['title'] = trim($data['title']);
        }
        if (array_key_exists('document_number', $data)) {
            $data['document_number'] = $data['document_number'] !== null
                ? (trim((string) $data['document_number']) ?: null)
                : null;
        }
        if (array_key_exists('notes', $data)) {
            $data['notes'] = $data['notes'] !== null ? (trim((string) $data['notes']) ?: null) : null;
        }

        $doc->fill($data)->save();
        $doc->load([
            'vehicle' => fn ($q) => $q->withoutGlobalScopes()->with(['customer' => fn ($c) => $c->withoutGlobalScopes()]),
        ]);

        return ApiResponse::success($this->transform($doc));
    }

    public function destroy(string $uuid, TenantContext $tenantContext, FileStoragePort $storage): JsonResponse
    {
        $doc = VehicleDocument::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantContext->id())
            ->where('uuid', $uuid)
            ->first();

        if (! $doc) {
            return ApiResponse::error('Document not found.', 'NOT_FOUND', 404);
        }

        $path = $doc->path;
        $doc->delete();
        if ($path) {
            $storage->delete($path);
        }

        return ApiResponse::success(['uuid' => $uuid, 'deleted' => true]);
    }

    public function download(string $uuid, TenantContext $tenantContext): StreamedResponse|JsonResponse
    {
        $doc = VehicleDocument::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantContext->id())
            ->where('uuid', $uuid)
            ->first();

        if (! $doc) {
            return ApiResponse::error('Document not found.', 'NOT_FOUND', 404);
        }

        $disk = Storage::disk($doc->disk ?: config('gms.storage.disk', 'local'));
        if (! $disk->exists($doc->path)) {
            return ApiResponse::error('File missing from storage.', 'FILE_MISSING', 404);
        }

        return $disk->download($doc->path, $doc->original_name, [
            'Content-Type' => $doc->mime_type,
        ]);
    }

    protected function emptySummary(): array
    {
        return [
            'total' => 0,
            'expired' => 0,
            'expiring' => 0,
            'valid' => 0,
        ];
    }

    protected function transform(VehicleDocument $doc): array
    {
        $vehicle = $doc->relationLoaded('vehicle') ? $doc->vehicle : null;
        $expiresOn = $doc->expires_on instanceof Carbon ? $doc->expires_on->toDateString() : $doc->expires_on;
        $issuedOn = $doc->issued_on instanceof Carbon ? $doc->issued_on->toDateString() : $doc->issued_on;

        return [
            'uuid' => $doc->uuid,
            'doc_type' => $doc->doc_type,
            'title' => $doc->title,
            'document_number' => $doc->document_number,
            'issued_on' => $issuedOn,
            'expires_on' => $expiresOn,
            'expiry_status' => $doc->expiryStatus(),
            'notes' => $doc->notes,
            'original_name' => $doc->original_name,
            'mime_type' => $doc->mime_type,
            'size_bytes' => $doc->size_bytes,
            'created_at' => $doc->created_at?->toIso8601String(),
            'vehicle' => $vehicle ? [
                'uuid' => $vehicle->uuid,
                'plate_no' => $vehicle->plate_no,
                'make' => $vehicle->make,
                'model' => $vehicle->model,
                'customer' => $vehicle->relationLoaded('customer') && $vehicle->customer ? [
                    'uuid' => $vehicle->customer->uuid,
                    'display_name' => $vehicle->customer->display_name,
                ] : null,
            ] : null,
        ];
    }
}
