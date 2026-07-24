<?php

namespace App\Domain\Shared\Services;

use App\Domain\Shared\Contracts\FileStoragePort;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class LocalFileStorageAdapter implements FileStoragePort
{
    public function store(
        int $tenantId,
        UploadedFile $file,
        ?int $branchId = null,
        ?string $folder = null
    ): string {
        $disk = config('gms.storage.disk', 'local');
        $directory = $this->buildDirectory($tenantId, $branchId, $folder);
        $filename = Str::uuid()->toString().'.'.$file->getClientOriginalExtension();

        $path = $file->storeAs($directory, $filename, $disk);

        if ($path === false) {
            throw new \RuntimeException('Failed to store uploaded file.');
        }

        return $path;
    }

    public function absolutePath(string $relativePath): string
    {
        return Storage::disk(config('gms.storage.disk', 'local'))->path($relativePath);
    }

    public function delete(string $relativePath): bool
    {
        return Storage::disk(config('gms.storage.disk', 'local'))->delete($relativePath);
    }

    public function tenantRoot(int $tenantId): string
    {
        $prefix = trim((string) config('gms.storage.root_prefix', 'tenants'), '/');

        return $prefix.'/'.$tenantId;
    }

    protected function buildDirectory(int $tenantId, ?int $branchId, ?string $folder): string
    {
        $parts = [$this->tenantRoot($tenantId)];

        if ($branchId !== null) {
            $parts[] = 'branches/'.$branchId;
        }

        if ($folder !== null && $folder !== '') {
            $parts[] = trim($folder, '/');
        } else {
            $parts[] = 'uploads';
        }

        return implode('/', $parts);
    }
}
