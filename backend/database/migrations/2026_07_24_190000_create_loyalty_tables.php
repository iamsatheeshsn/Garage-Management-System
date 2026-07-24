<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('loyalty_programs', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->string('name', 120)->default('Garage Rewards');
            $table->boolean('is_active')->default(true);
            $table->decimal('earn_spend_amount', 12, 2)->default(100); // spend this amount…
            $table->unsignedInteger('earn_points')->default(1); // …to earn these points
            $table->decimal('point_value', 12, 4)->default(1); // currency value of 1 point when redeeming
            $table->unsignedInteger('min_redeem_points')->default(100);
            $table->unsignedInteger('welcome_bonus_points')->default(0);
            $table->unsignedInteger('points_expiry_days')->nullable();
            $table->text('terms')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique('tenant_id');
        });

        Schema::create('loyalty_tiers', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->string('code', 40);
            $table->string('name', 80);
            $table->unsignedInteger('min_points')->default(0);
            $table->decimal('earn_multiplier', 5, 2)->default(1);
            $table->string('benefits', 500)->nullable();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['tenant_id', 'code']);
            $table->index(['tenant_id', 'min_points']);
        });

        Schema::create('loyalty_members', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('customer_id')->constrained('customers')->restrictOnDelete();
            $table->foreignId('loyalty_tier_id')->nullable()->constrained('loyalty_tiers')->nullOnDelete();
            $table->string('member_code', 40);
            $table->string('status', 20)->default('active'); // active, suspended, closed
            $table->integer('points_balance')->default(0);
            $table->unsignedInteger('lifetime_earned')->default(0);
            $table->unsignedInteger('lifetime_redeemed')->default(0);
            $table->date('enrolled_on');
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['tenant_id', 'customer_id']);
            $table->unique(['tenant_id', 'member_code']);
            $table->index(['tenant_id', 'status']);
        });

        Schema::create('loyalty_point_entries', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('loyalty_member_id')->constrained('loyalty_members')->cascadeOnDelete();
            $table->string('entry_type', 20); // earn, redeem, adjust, bonus
            $table->integer('points'); // signed
            $table->integer('balance_after');
            $table->string('reason', 255)->nullable();
            $table->timestamps();

            $table->index(['tenant_id', 'loyalty_member_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('loyalty_point_entries');
        Schema::dropIfExists('loyalty_members');
        Schema::dropIfExists('loyalty_tiers');
        Schema::dropIfExists('loyalty_programs');
    }
};
