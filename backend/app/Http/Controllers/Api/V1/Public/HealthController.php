<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Domain\Shared\Support\ApiResponse;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

class HealthController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return ApiResponse::success([
            'status' => 'ok',
            'service' => 'gms-api',
            'version' => 'v1',
            'timestamp' => now()->toIso8601String(),
        ]);
    }
}
