<?php

namespace App\Http\Controllers\Api\V1\Customer\Concerns;

use App\Domain\Crm\Models\Customer;
use App\Domain\Identity\Models\CustomerUser;
use App\Domain\Shared\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

trait ResolvesLinkedCustomer
{
    protected function requireCustomer(CustomerUser $user): Customer|JsonResponse
    {
        if (! $user->customer_id) {
            return ApiResponse::error(
                'This portal login is not linked to a customer account.',
                'CUSTOMER_NOT_LINKED',
                422
            );
        }

        $customer = Customer::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $user->tenant_id)
            ->where('id', $user->customer_id)
            ->first();

        if (! $customer) {
            return ApiResponse::error('Linked customer record was not found.', 'CUSTOMER_MISSING', 404);
        }

        return $customer;
    }
}
