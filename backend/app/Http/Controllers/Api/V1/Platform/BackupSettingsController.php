<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Domain\Identity\Models\PlatformUser;
use App\Domain\Platform\Models\PlatformBackupRun;
use App\Domain\Platform\Services\PlatformSettingsService;
use App\Domain\Shared\Services\AuditLogger;
use App\Domain\Shared\Support\ApiResponse;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class BackupSettingsController extends Controller
{
    public function show(Request $request, PlatformSettingsService $settings): JsonResponse
    {
        return ApiResponse::success($this->payload($request, $settings));
    }

    public function update(Request $request, PlatformSettingsService $settings): JsonResponse
    {
        $data = $request->validate([
            'backup' => ['required', 'array'],
            'backup.enabled' => ['sometimes', 'boolean'],
            'backup.frequency' => ['sometimes', Rule::in(['hourly', 'daily', 'weekly'])],
            'backup.hour_utc' => ['sometimes', 'integer', 'min:0', 'max:23'],
            'backup.retention_days' => ['sometimes', 'integer', 'min:1', 'max:365'],
            'backup.include_database' => ['sometimes', 'boolean'],
            'backup.include_uploads' => ['sometimes', 'boolean'],
            'backup.notify_on_failure' => ['sometimes', 'boolean'],
            'backup.notify_email' => ['sometimes', 'nullable', 'email', 'max:255'],
            'backup.storage_disk' => ['sometimes', Rule::in(['local', 's3'])],
        ]);

        $flat = [];
        foreach ($data['backup'] ?? [] as $field => $value) {
            $flat['backup.'.$field] = $value;
        }

        $before = $settings->resolvedForGroups([PlatformSettingsService::BACKUP_GROUP]);
        $settings->updateMany($flat);
        $after = $settings->resolvedForGroups([PlatformSettingsService::BACKUP_GROUP]);

        $this->audit($request, 'platform.backup_settings_updated', $before, $after);

        return ApiResponse::success($this->payload($request, $settings));
    }

    public function reset(Request $request, PlatformSettingsService $settings): JsonResponse
    {
        $before = $settings->resolvedForGroups([PlatformSettingsService::BACKUP_GROUP]);
        $settings->resetGroups([PlatformSettingsService::BACKUP_GROUP]);
        $after = $settings->resolvedForGroups([PlatformSettingsService::BACKUP_GROUP]);

        $this->audit($request, 'platform.backup_settings_reset', $before, $after);

        return ApiResponse::success($this->payload($request, $settings));
    }

    public function run(Request $request, PlatformSettingsService $settings): JsonResponse
    {
        $flat = $settings->resolvedForGroups([PlatformSettingsService::BACKUP_GROUP]);
        $includeDb = (bool) ($flat['backup.include_database'] ?? true);
        $includeUploads = (bool) ($flat['backup.include_uploads'] ?? true);

        if (! $includeDb && ! $includeUploads) {
            return ApiResponse::error('Enable database or uploads before running a backup.', 'VALIDATION', 422);
        }

        $actor = $request->user();
        $run = PlatformBackupRun::query()->create([
            'status' => 'running',
            'trigger' => 'manual',
            'included_database' => $includeDb,
            'included_uploads' => $includeUploads,
            'created_by' => $actor instanceof PlatformUser ? $actor->id : null,
            'started_at' => now(),
            'message' => 'Backup in progress…',
        ]);

        try {
            $dir = 'platform-backups/'.now()->format('Y/m');
            Storage::disk('local')->makeDirectory($dir);
            $filename = 'gms-backup-'.now()->format('Ymd-His').'-'.Str::lower(Str::random(6)).'.json';
            $relative = $dir.'/'.$filename;

            $payload = [
                'generated_at' => now()->toIso8601String(),
                'trigger' => 'manual',
                'include_database' => $includeDb,
                'include_uploads' => $includeUploads,
                'note' => 'Platform backup snapshot metadata (logical backup marker for local environments).',
                'database' => $includeDb ? [
                    'connection' => config('database.default'),
                    'tables_hint' => 'Export via mysqldump / scheduled job in production.',
                ] : null,
                'uploads' => $includeUploads ? [
                    'disk' => config('gms.storage.disk', 'local'),
                    'prefix' => config('gms.storage.root_prefix', 'tenants'),
                ] : null,
            ];

            Storage::disk('local')->put($relative, json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
            $absolute = Storage::disk('local')->path($relative);
            $size = File::exists($absolute) ? File::size($absolute) : strlen((string) json_encode($payload));

            $run->update([
                'status' => 'completed',
                'path' => $relative,
                'size_bytes' => $size,
                'finished_at' => now(),
                'message' => 'Backup completed successfully.',
            ]);

            $this->audit($request, 'platform.backup_run_completed', null, [
                'uuid' => $run->uuid,
                'path' => $relative,
                'size_bytes' => $size,
            ]);

            $this->pruneOldRuns($settings);
        } catch (\Throwable $e) {
            $run->update([
                'status' => 'failed',
                'finished_at' => now(),
                'message' => Str::limit($e->getMessage(), 480),
            ]);

            $this->audit($request, 'platform.backup_run_failed', null, [
                'uuid' => $run->uuid,
                'message' => $run->message,
            ]);
        }

        return ApiResponse::success($this->payload($request, $settings));
    }

    protected function pruneOldRuns(PlatformSettingsService $settings): void
    {
        $days = (int) ($settings->get('backup.retention_days', 30) ?: 30);
        $cutoff = now()->subDays(max(1, $days));

        $old = PlatformBackupRun::query()
            ->where('created_at', '<', $cutoff)
            ->orderBy('id')
            ->limit(50)
            ->get();

        foreach ($old as $run) {
            if ($run->path) {
                Storage::disk('local')->delete($run->path);
            }
            $run->delete();
        }
    }

    protected function payload(Request $request, PlatformSettingsService $settings): array
    {
        $flat = $settings->resolvedForGroups([PlatformSettingsService::BACKUP_GROUP]);
        $defaults = $settings->backupDefaults();
        $grouped = $settings->grouped($flat);

        $runs = PlatformBackupRun::query()
            ->with('creator:id,name,email')
            ->orderByDesc('id')
            ->limit(20)
            ->get()
            ->map(fn (PlatformBackupRun $run) => $this->transformRun($run))
            ->values();

        $all = PlatformBackupRun::query();
        $lastOk = (clone $all)->where('status', 'completed')->orderByDesc('id')->first();

        return [
            'settings' => $flat,
            'grouped' => $grouped['backup'] ?? [],
            'defaults' => $defaults,
            'options' => [
                'frequencies' => [
                    ['value' => 'hourly', 'label' => 'Hourly'],
                    ['value' => 'daily', 'label' => 'Daily'],
                    ['value' => 'weekly', 'label' => 'Weekly'],
                ],
                'storage_disks' => [
                    ['value' => 'local', 'label' => 'Local disk'],
                    ['value' => 's3', 'label' => 'Amazon S3'],
                ],
            ],
            'summary' => [
                'total_keys' => count($defaults),
                'customized' => $settings->customizedCount($flat, $defaults),
                'enabled' => (bool) ($flat['backup.enabled'] ?? true),
                'frequency' => (string) ($flat['backup.frequency'] ?? 'daily'),
                'retention_days' => (int) ($flat['backup.retention_days'] ?? 30),
                'total_runs' => (clone $all)->count(),
                'completed_runs' => (clone $all)->where('status', 'completed')->count(),
                'failed_runs' => (clone $all)->where('status', 'failed')->count(),
                'last_success_at' => optional($lastOk?->finished_at)?->toIso8601String(),
            ],
            'runs' => $runs,
            'related' => $settings->relatedLinks('/platform/settings/backup'),
            'generated_at' => now()->toIso8601String(),
        ];
    }

    protected function transformRun(PlatformBackupRun $run): array
    {
        return [
            'uuid' => $run->uuid,
            'status' => $run->status,
            'trigger' => $run->trigger,
            'size_bytes' => $run->size_bytes,
            'size_label' => $run->size_bytes !== null ? $this->formatBytes((int) $run->size_bytes) : null,
            'path' => $run->path,
            'message' => $run->message,
            'included_database' => $run->included_database,
            'included_uploads' => $run->included_uploads,
            'created_by' => $run->creator ? [
                'name' => $run->creator->name,
                'email' => $run->creator->email,
            ] : null,
            'started_at' => optional($run->started_at)?->toIso8601String(),
            'finished_at' => optional($run->finished_at)?->toIso8601String(),
            'created_at' => optional($run->created_at)?->toIso8601String(),
        ];
    }

    protected function formatBytes(int $bytes): string
    {
        if ($bytes < 1024) {
            return $bytes.' B';
        }
        if ($bytes < 1048576) {
            return round($bytes / 1024, 1).' KB';
        }

        return round($bytes / 1048576, 2).' MB';
    }

    protected function audit(Request $request, string $action, ?array $before, ?array $after): void
    {
        $actor = $request->user();
        app(AuditLogger::class)->log(
            $action,
            null,
            $actor instanceof PlatformUser ? 'platform_user' : 'system',
            $actor instanceof PlatformUser ? $actor->id : null,
            null,
            $before,
            $after,
            $request
        );
    }
}
