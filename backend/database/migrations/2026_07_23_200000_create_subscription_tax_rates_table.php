<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('subscription_tax_rates', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->string('code', 40)->unique();
            $table->string('name', 120);
            $table->string('description', 500)->nullable();
            $table->string('tax_type', 30)->default('gst'); // gst | vat | sales | other
            $table->decimal('rate_percent', 8, 4);
            $table->boolean('is_inclusive')->default(false);
            $table->char('currency_code', 3)->default('INR');
            $table->string('country_code', 2)->nullable();
            $table->string('region', 100)->nullable();
            $table->json('plan_codes')->nullable();
            $table->boolean('is_default')->default(false);
            $table->boolean('is_active')->default(true);
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['is_active', 'is_default']);
            $table->index('tax_type');
            $table->index('country_code');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('subscription_tax_rates');
    }
};
