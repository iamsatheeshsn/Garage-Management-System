<?php

namespace App\Domain\Tenancy\Services;

use App\Domain\Tenancy\Models\Tenant;
use Illuminate\Http\Request;

class TenantResolver
{
    public function resolve(Request $request): ?Tenant
    {
        $strategy = config('gms.tenant.resolver', 'subdomain');

        $slug = match ($strategy) {
            'header' => $this->fromHeader($request),
            'path' => $this->fromPath($request),
            default => $this->fromSubdomain($request) ?? $this->fromHeader($request),
        };

        if ($slug === null || $slug === '') {
            return null;
        }

        return Tenant::query()->where('slug', $slug)->first();
    }

    protected function fromSubdomain(Request $request): ?string
    {
        $host = strtolower($request->getHost());
        $central = array_map('strtolower', config('gms.central_domains', []));

        if (in_array($host, $central, true)) {
            return null;
        }

        // Allow local patterns: {tenant}.localhost
        if (str_ends_with($host, '.localhost')) {
            return substr($host, 0, -strlen('.localhost'));
        }

        $parts = explode('.', $host);

        if (count($parts) < 3) {
            return null;
        }

        return $parts[0];
    }

    protected function fromHeader(Request $request): ?string
    {
        $header = config('gms.tenant.header', 'X-Tenant');

        $value = $request->headers->get($header);

        return is_string($value) ? strtolower(trim($value)) : null;
    }

    protected function fromPath(Request $request): ?string
    {
        $segment = $request->segment(1);

        return is_string($segment) ? strtolower($segment) : null;
    }
}
