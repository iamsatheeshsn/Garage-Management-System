<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('plans', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->string('code', 50)->unique();
            $table->string('name', 100);
            $table->unsignedInteger('max_branches')->default(1);
            $table->unsignedInteger('max_users')->default(5);
            $table->unsignedInteger('max_storage_mb')->default(1024);
            $table->boolean('is_active')->default(true);
            $table->json('meta_json')->nullable();
            $table->timestamps();
        });

        Schema::create('plan_entitlements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('plan_id')->constrained('plans')->cascadeOnDelete();
            $table->string('feature_key', 100);
            $table->boolean('is_enabled')->default(true);
            $table->unsignedInteger('limit_value')->nullable();
            $table->timestamps();

            $table->unique(['plan_id', 'feature_key']);
        });

        Schema::create('tenants', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->string('slug', 63)->unique();
            $table->string('legal_name');
            $table->string('trade_name')->nullable();
            $table->string('status', 30)->default('trial');
            $table->foreignId('plan_id')->constrained('plans')->restrictOnDelete();
            $table->string('timezone', 64)->default('UTC');
            $table->char('currency_code', 3)->default('INR');
            $table->string('locale', 20)->default('en');
            $table->string('tax_id', 100)->nullable();
            $table->unsignedBigInteger('logo_file_id')->nullable();
            $table->timestamp('trial_ends_at')->nullable();
            $table->timestamp('suspended_at')->nullable();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('tenant_settings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->string('key', 100);
            $table->json('value_json');
            $table->timestamps();

            $table->unique(['tenant_id', 'key']);
        });

        Schema::create('feature_flags', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->nullable()->constrained('tenants')->cascadeOnDelete();
            $table->string('feature_key', 100);
            $table->boolean('is_enabled')->default(false);
            $table->timestamps();

            $table->unique(['tenant_id', 'feature_key']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('feature_flags');
        Schema::dropIfExists('tenant_settings');
        Schema::dropIfExists('tenants');
        Schema::dropIfExists('plan_entitlements');
        Schema::dropIfExists('plans');
    }
};
