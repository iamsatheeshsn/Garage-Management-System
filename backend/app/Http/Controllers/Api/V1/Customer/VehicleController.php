<?php

namespace App\Http\Controllers\Api\V1\Customer;

use App\Domain\Identity\Models\CustomerUser;
use App\Domain\Shared\Support\ApiResponse;
use App\Domain\Tenancy\Services\TenantContext;
use App\Domain\Vehicle\Models\Vehicle;
use App\Http\Controllers\Api\V1\Customer\Concerns\ResolvesLinkedCustomer;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class VehicleController extends Controller
{
    use ResolvesLinkedCustomer;

    public function index(Request $request, TenantContext $ctx): JsonResponse
    {
        /** @var CustomerUser $user */
        $user = $request->user();
        $customer = $this->requireCustomer($user);
        if ($customer instanceof JsonResponse) {
            return $customer;
        }

        $vehicles = Vehicle::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $ctx->id())
            ->where('customer_id', $customer->id)
            ->orderBy('plate_no')
            ->get()
            ->map(fn (Vehicle $v) => [
                'uuid' => $v->uuid,
                'plate_no' => $v->plate_no,
                'make' => $v->make,
                'model' => $v->model,
                'year' => $v->year,
                'color' => $v->color,
                'fuel_type' => $v->fuel_type,
                'last_odometer' => $v->last_odometer,
            ]);

        return ApiResponse::success($vehicles);
    }
}
