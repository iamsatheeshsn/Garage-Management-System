<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('device_registrations', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->string('owner_type', 32); // staff_user | customer_user
            $table->unsignedBigInteger('owner_id');
            $table->string('platform', 32); // ios | android | web | other
            $table->string('push_token', 512)->nullable();
            $table->string('device_name', 120)->nullable();
            $table->string('app_version', 40)->nullable();
            $table->string('client_name', 80)->nullable();
            $table->timestamp('last_seen_at')->nullable();
            $table->timestamp('revoked_at')->nullable();
            $table->timestamps();

            $table->index(['tenant_id', 'owner_type', 'owner_id'], 'device_owner_idx');
            $table->unique(['tenant_id', 'push_token'], 'device_tenant_push_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('device_registrations');
    }
};
