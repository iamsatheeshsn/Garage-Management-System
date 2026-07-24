<?php

use App\Http\Middleware\CaptureClientContext;
use App\Http\Middleware\CheckPermission;
use App\Http\Middleware\EnsureRealm;
use App\Http\Middleware\EnsureTenantIsActive;
use App\Http\Middleware\EnsureUserBelongsToTenant;
use App\Http\Middleware\ForceJsonResponse;
use App\Http\Middleware\ResolveTenant;
use App\Http\Middleware\SetBranchContext;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        apiPrefix: 'api',
    )
    ->withMiddleware(function (Middleware $middleware) {
        $middleware->alias([
            'tenant.resolve' => ResolveTenant::class,
            'tenant.active' => EnsureTenantIsActive::class,
            'branch.context' => SetBranchContext::class,
            'force.json' => ForceJsonResponse::class,
            'realm' => EnsureRealm::class,
            'permission' => CheckPermission::class,
            'client.context' => CaptureClientContext::class,
            'tenant.owns_user' => EnsureUserBelongsToTenant::class,
        ]);

        $middleware->appendToGroup('api', [
            CaptureClientContext::class,
        ]);

        // Admin/customer portals and mobile clients use Bearer Sanctum tokens.
        // Do not enable statefulApi() — that applies cookie CSRF to SPA origins
        // (e.g. localhost:5173) and breaks token-only login with "CSRF token mismatch".
    })
    ->withExceptions(function (Exceptions $exceptions) {
        $exceptions->shouldRenderJsonWhen(function (Request $request) {
            return $request->is('api/*') || $request->expectsJson();
        });

        $exceptions->render(function (ValidationException $e, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            return response()->json([
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                    'message' => 'The given data was invalid.',
                    'fields' => $e->errors(),
                ],
            ], 422);
        });

        $exceptions->render(function (HttpExceptionInterface $e, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            return response()->json([
                'error' => [
                    'code' => 'HTTP_'.$e->getStatusCode(),
                    'message' => $e->getMessage() !== '' ? $e->getMessage() : 'HTTP error.',
                ],
            ], $e->getStatusCode());
        });
    })->create();
