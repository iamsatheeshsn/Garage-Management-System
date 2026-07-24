<?php

namespace App\Domain\Shared\Contracts;

use Illuminate\Http\UploadedFile;

interface FileStoragePort
{
    /**
     * Store a private tenant-scoped file and return the relative path.
     */
    public function store(
        int $tenantId,
        UploadedFile $file,
        ?int $branchId = null,
        ?string $folder = null
    ): string;

    /**
     * Absolute filesystem path for a relative tenant path.
     */
    public function absolutePath(string $relativePath): string;

    /**
     * Delete a stored relative path if it exists.
     */
    public function delete(string $relativePath): bool;

    /**
     * Build the tenant root prefix path.
     */
    public function tenantRoot(int $tenantId): string;
}
