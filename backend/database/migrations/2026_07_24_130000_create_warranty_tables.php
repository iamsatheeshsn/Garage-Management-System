<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('warranty_services', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->string('code', 40);
            $table->string('name', 200);
            $table->text('description')->nullable();
            $table->unsignedSmallInteger('coverage_months')->nullable();
            $table->unsignedInteger('coverage_km')->nullable();
            $table->foreignId('service_id')->nullable()->constrained('services')->nullOnDelete();
            $table->boolean('is_active')->default(true);
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['tenant_id', 'code']);
            $table->index(['tenant_id', 'is_active']);
        });

        Schema::create('warranty_claims', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->string('claim_number', 40)->nullable();
            $table->foreignId('customer_id')->constrained('customers')->restrictOnDelete();
            $table->foreignId('vehicle_id')->nullable()->constrained('vehicles')->nullOnDelete();
            $table->foreignId('warranty_service_id')->nullable()->constrained('warranty_services')->nullOnDelete();
            $table->foreignId('work_order_id')->nullable()->constrained('work_orders')->nullOnDelete();
            $table->date('claim_date');
            $table->string('status', 30)->default('draft');
            // draft, submitted, under_review, approved, rejected, closed
            $table->string('priority', 20)->default('normal'); // low, normal, high, urgent
            $table->string('title', 200);
            $table->text('issue_summary')->nullable();
            $table->text('diagnosis')->nullable();
            $table->text('resolution_notes')->nullable();
            $table->decimal('claimed_amount', 14, 2)->default(0);
            $table->decimal('approved_amount', 14, 2)->nullable();
            $table->string('reference_no', 100)->nullable();
            $table->foreignId('reported_by_staff_user_id')->nullable()->constrained('staff_users')->nullOnDelete();
            $table->dateTime('submitted_at')->nullable();
            $table->dateTime('resolved_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['tenant_id', 'branch_id', 'claim_number']);
            $table->index(['tenant_id', 'status']);
            $table->index(['tenant_id', 'claim_date']);
            $table->index(['tenant_id', 'customer_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('warranty_claims');
        Schema::dropIfExists('warranty_services');
    }
};
