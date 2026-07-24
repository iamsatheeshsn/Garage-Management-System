<?php

namespace App\Domain\Mobile\Services;

/**
 * Request-scoped identity of the calling client (web SPA or future native app).
 */
class ClientContext
{
    private ?string $name = null;

    private ?string $version = null;

    private ?string $platform = null;

    public function set(?string $name, ?string $version, ?string $platform): void
    {
        $this->name = $name !== null && $name !== '' ? $name : null;
        $this->version = $version !== null && $version !== '' ? $version : null;
        $this->platform = $platform !== null && $platform !== '' ? strtolower($platform) : null;
    }

    public function name(): ?string
    {
        return $this->name;
    }

    public function version(): ?string
    {
        return $this->version;
    }

    public function platform(): ?string
    {
        return $this->platform;
    }

    public function isNative(): bool
    {
        return in_array($this->platform, ['ios', 'android'], true);
    }

    public function toArray(): array
    {
        return [
            'name' => $this->name,
            'version' => $this->version,
            'platform' => $this->platform,
        ];
    }
}
