<?php

namespace App\Providers;

use App\Domain\Shared\Contracts\FileStoragePort;
use App\Domain\Shared\Services\LocalFileStorageAdapter;
use App\Domain\Organization\Services\BranchContext;
use App\Domain\Tenancy\Services\TenantContext;
use App\Domain\Tenancy\Services\TenantResolver;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(TenantContext::class);
        $this->app->singleton(BranchContext::class);
        $this->app->singleton(TenantResolver::class);
        $this->app->singleton(FileStoragePort::class, LocalFileStorageAdapter::class);
        $this->app->scoped(\App\Domain\Mobile\Services\ClientContext::class);
    }

    public function boot(): void
    {
        //
    }
}
