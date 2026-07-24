<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('work_orders', function (Blueprint $table) {
            $table->text('inspection_notes')->nullable()->after('customer_notes');
            $table->dateTime('inspection_completed_at')->nullable()->after('inspection_notes');
            $table->dateTime('service_started_at')->nullable()->after('inspection_completed_at');
            $table->text('qa_notes')->nullable()->after('qc_by_staff_user_id');
        });

        Schema::create('work_order_inspections', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('work_order_id')->constrained('work_orders')->cascadeOnDelete();
            $table->string('item_code', 60)->nullable();
            $table->string('label');
            $table->string('result', 30)->default('ok'); // ok | attention | fail | na
            $table->text('notes')->nullable();
            $table->unsignedBigInteger('inspected_by')->nullable();
            $table->timestamps();

            $table->index(['tenant_id', 'work_order_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('work_order_inspections');
        Schema::table('work_orders', function (Blueprint $table) {
            $table->dropColumn([
                'inspection_notes',
                'inspection_completed_at',
                'service_started_at',
                'qa_notes',
            ]);
        });
    }
};
