<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('platform_whatsapp_providers', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->string('code', 40)->unique();
            $table->string('name', 120);
            $table->string('description', 500)->nullable();
            $table->string('driver', 30)->default('meta'); // meta|twilio|messagebird|gupshup|dialog360|log
            $table->string('phone_number_id', 80)->nullable(); // Meta Cloud API phone number ID
            $table->string('business_account_id', 80)->nullable(); // WABA / business account id
            $table->text('api_token')->nullable(); // encrypted access token
            $table->text('api_secret')->nullable(); // encrypted (app secret / auth token)
            $table->string('display_phone', 40); // E.164 or display number shown to customers
            $table->string('api_base_url', 255)->nullable();
            $table->string('webhook_verify_token', 191)->nullable(); // not secret by nature but keep private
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
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_whatsapp_providers');
    }
};
