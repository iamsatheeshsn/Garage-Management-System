<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('platform_payment_gateways', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->string('code', 40)->unique();
            $table->string('name', 120);
            $table->string('description', 500)->nullable();
            $table->string('driver', 30)->default('razorpay'); // razorpay|stripe|paypal|payu|cashfree|phonepe|manual|log
            $table->string('mode', 20)->default('test'); // test|live
            $table->string('merchant_id', 191)->nullable();
            $table->string('public_key', 255)->nullable(); // publishable / key id (non-secret display)
            $table->text('api_key')->nullable(); // encrypted (client id / key id when sensitive)
            $table->text('api_secret')->nullable(); // encrypted
            $table->text('webhook_secret')->nullable(); // encrypted
            $table->string('currency_code', 3)->default('INR');
            $table->string('statement_descriptor', 22)->nullable();
            $table->string('api_base_url', 255)->nullable();
            $table->boolean('is_default')->default(false);
            $table->boolean('is_active')->default(true);
            $table->string('last_test_status', 30)->nullable(); // passed|failed|untested
            $table->text('last_test_message')->nullable();
            $table->timestamp('last_tested_at')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['is_active', 'is_default']);
            $table->index('driver');
            $table->index('mode');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_payment_gateways');
    }
};
