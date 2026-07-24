<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Domain\Mobile\Services\MobileReadinessService;
use App\Domain\Shared\Support\ApiResponse;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

class MobileReadinessController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return ApiResponse::success(app(MobileReadinessService::class)->manifest());
    }
}
