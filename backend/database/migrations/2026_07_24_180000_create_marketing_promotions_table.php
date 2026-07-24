<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('marketing_promotions', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->string('code', 40);
            $table->string('title', 160);
            $table->string('headline', 200)->nullable();
            $table->string('description', 1000)->nullable();
            $table->string('promo_type', 30)->default('seasonal'); // seasonal, service_package, referral, loyalty_boost, flash_sale, custom
            $table->string('discount_type', 20)->default('none'); // none | percent | fixed
            $table->decimal('discount_value', 12, 2)->nullable();
            $table->string('channel', 30)->default('all'); // all | walk_in | online | sms | email
            $table->unsignedSmallInteger('priority')->default(0);
            $table->string('badge_label', 60)->nullable();
            $table->boolean('is_active')->default(true);
            $table->boolean('featured')->default(false);
            $table->timestamp('starts_at')->nullable();
            $table->timestamp('ends_at')->nullable();
            $table->text('terms')->nullable();
            $table->text('notes')->nullable();
            $table->unsignedInteger('impressions')->default(0);
            $table->unsignedInteger('conversions')->default(0);
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['tenant_id', 'code']);
            $table->index(['tenant_id', 'is_active']);
            $table->index(['tenant_id', 'promo_type']);
            $table->index(['tenant_id', 'channel']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('marketing_promotions');
    }
};
