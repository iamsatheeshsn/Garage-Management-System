<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('fleet_accounts', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('customer_id')->constrained('customers')->restrictOnDelete();
            $table->string('account_code', 40);
            $table->string('primary_contact_name', 150)->nullable();
            $table->string('primary_contact_phone', 30)->nullable();
            $table->string('primary_contact_email', 191)->nullable();
            $table->string('billing_email', 191)->nullable();
            $table->string('status', 20)->default('active'); // active, inactive, suspended
            $table->string('billing_cycle', 20)->default('monthly'); // monthly, weekly, per_job
            $table->unsignedSmallInteger('payment_terms_days')->default(30);
            $table->decimal('credit_limit', 14, 2)->nullable();
            $table->date('account_opened_on')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['tenant_id', 'account_code']);
            $table->unique(['tenant_id', 'customer_id']);
            $table->index(['tenant_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('fleet_accounts');
    }
};
