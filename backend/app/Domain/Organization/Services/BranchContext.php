<?php

namespace App\Domain\Organization\Services;

use App\Domain\Organization\Models\Branch;

class BranchContext
{
    protected ?Branch $branch = null;

    public function set(?Branch $branch): void
    {
        $this->branch = $branch;
    }

    public function clear(): void
    {
        $this->branch = null;
    }

    public function get(): ?Branch
    {
        return $this->branch;
    }

    public function id(): ?int
    {
        return $this->branch?->id;
    }

    public function check(): bool
    {
        return $this->branch !== null;
    }

    public function require(): Branch
    {
        if ($this->branch === null) {
            throw new \RuntimeException('Branch context is not set.');
        }

        return $this->branch;
    }
}
