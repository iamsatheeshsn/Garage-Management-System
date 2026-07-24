<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('fleet_contracts', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('fleet_account_id')->constrained('fleet_accounts')->restrictOnDelete();
            $table->string('contract_number', 40);
            $table->string('title', 200);
            $table->string('status', 20)->default('draft'); // draft, active, expired, cancelled
            $table->date('start_date');
            $table->date('end_date')->nullable();
            $table->date('signed_on')->nullable();
            $table->decimal('contract_value', 14, 2)->default(0);
            $table->string('billing_cycle', 20)->default('monthly'); // monthly, quarterly, yearly, per_job
            $table->unsignedSmallInteger('payment_terms_days')->default(30);
            $table->unsignedInteger('vehicle_limit')->nullable();
            $table->boolean('auto_renew')->default(false);
            $table->text('coverage_summary')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['tenant_id', 'contract_number']);
            $table->index(['tenant_id', 'status']);
            $table->index(['tenant_id', 'fleet_account_id']);
            $table->index(['tenant_id', 'end_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('fleet_contracts');
    }
};
