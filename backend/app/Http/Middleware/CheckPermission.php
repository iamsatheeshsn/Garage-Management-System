<?php

namespace App\Http\Middleware;

use App\Domain\Identity\Models\StaffUser;
use App\Domain\Identity\Services\RbacService;
use App\Domain\Shared\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class CheckPermission
{
    /**
     * Usage: permission:users.manage  OR  permission:users.manage,roles.manage (ANY)
     */
    public function handle(Request $request, Closure $next, string ...$permissions): Response
    {
        $user = $request->user();

        if (! $user instanceof StaffUser) {
            return ApiResponse::error('Staff authentication required.', 'REALM_UNAUTHORIZED', 401);
        }

        $codes = [];
        foreach ($permissions as $permission) {
            foreach (explode(',', $permission) as $code) {
                $code = trim($code);
                if ($code !== '') {
                    $codes[] = $code;
                }
            }
        }

        if ($codes === [] || ! app(RbacService::class)->hasAnyPermission($user, $codes)) {
            return ApiResponse::error('You do not have permission to perform this action.', 'FORBIDDEN', 403);
        }

        return $next($request);
    }
}
