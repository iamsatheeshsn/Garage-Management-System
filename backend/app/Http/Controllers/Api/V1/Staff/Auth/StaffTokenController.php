<?php

namespace App\Http\Controllers\Api\V1\Staff\Auth;

use App\Domain\Identity\Models\StaffUser;
use App\Domain\Shared\Support\ApiResponse;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StaffTokenController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        /** @var StaffUser $user */
        $user = $request->user();
        $currentId = $user->currentAccessToken()?->id;

        $tokens = $user->tokens()
            ->orderByDesc('last_used_at')
            ->orderByDesc('id')
            ->get()
            ->map(fn ($token) => [
                'id' => $token->id,
                'name' => $token->name,
                'last_used_at' => optional($token->last_used_at)?->toIso8601String(),
                'created_at' => optional($token->created_at)?->toIso8601String(),
                'is_current' => $currentId !== null && (int) $token->id === (int) $currentId,
            ])
            ->values()
            ->all();

        return ApiResponse::success($tokens);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        /** @var StaffUser $user */
        $user = $request->user();
        $token = $user->tokens()->where('id', $id)->first();

        if (! $token) {
            return ApiResponse::error('Token not found.', 'NOT_FOUND', 404);
        }

        $token->delete();

        return ApiResponse::success(['message' => 'Token revoked.']);
    }
}
