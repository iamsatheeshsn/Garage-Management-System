<?php

namespace App\Http\Middleware;

use App\Domain\Mobile\Services\ClientContext;
use App\Domain\Shared\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class CaptureClientContext
{
    public function handle(Request $request, Closure $next): Response
    {
        $nameHeader = (string) config('gms.client.headers.name', 'X-Client-Name');
        $versionHeader = (string) config('gms.client.headers.version', 'X-Client-Version');
        $platformHeader = (string) config('gms.client.headers.platform', 'X-Client-Platform');

        $name = $request->header($nameHeader);
        $version = $request->header($versionHeader);
        $platform = $request->header($platformHeader);

        app(ClientContext::class)->set(
            is_string($name) ? trim($name) : null,
            is_string($version) ? trim($version) : null,
            is_string($platform) ? trim($platform) : null,
        );

        if ($blocked = $this->minVersionViolation($name, $version)) {
            return $blocked;
        }

        return $next($request);
    }

    private function minVersionViolation(mixed $name, mixed $version): ?Response
    {
        if (! is_string($name) || $name === '') {
            return null;
        }

        $mins = config('gms.client.min_versions', []);
        if (! is_array($mins) || ! isset($mins[$name]) || $mins[$name] === null || $mins[$name] === '') {
            return null;
        }

        $required = (string) $mins[$name];
        $current = is_string($version) ? $version : '';

        if ($current === '' || version_compare($current, $required, '<')) {
            return ApiResponse::error(
                "Client '{$name}' requires version {$required} or newer.",
                'CLIENT_UPDATE_REQUIRED',
                426,
                meta: [
                    'client_name' => $name,
                    'client_version' => $current !== '' ? $current : null,
                    'min_version' => $required,
                ]
            );
        }

        return null;
    }
}
