<?php

namespace App\Http\Controllers\Api\V1\Staff;

use App\Domain\Identity\Services\RbacService;
use App\Domain\Shared\Support\ApiResponse;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

class PermissionController extends Controller
{
    public function index(): JsonResponse
    {
        $rbac = app(RbacService::class);

        return ApiResponse::success([
            'grouped' => $rbac->permissionsGrouped('tenant'),
            'codes' => collect($rbac->permissionsGrouped('tenant'))
                ->flatMap(fn ($g) => collect($g['permissions'])->pluck('code'))
                ->values()
                ->all(),
        ]);
    }
}
