<?php

namespace App\Http\Middleware;

use App\Domain\Identity\Models\CustomerUser;
use App\Domain\Identity\Models\PlatformUser;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Shared\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureRealm
{
    public function handle(Request $request, Closure $next, string $realm): Response
    {
        $user = $request->user();

        $expected = match ($realm) {
            'staff' => StaffUser::class,
            'customer' => CustomerUser::class,
            'platform' => PlatformUser::class,
            default => null,
        };

        if ($expected === null || ! $user instanceof $expected) {
            return ApiResponse::error('Unauthenticated for this realm.', 'REALM_UNAUTHORIZED', 401);
        }

        return $next($request);
    }
}
