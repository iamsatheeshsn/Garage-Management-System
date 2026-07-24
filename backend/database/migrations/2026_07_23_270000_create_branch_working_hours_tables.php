<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('branch_working_hours', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->unsignedTinyInteger('weekday'); // 0=Sunday … 6=Saturday (Carbon)
            $table->time('opens_at')->nullable();
            $table->time('closes_at')->nullable();
            $table->timestamps();

            $table->unique(['branch_id', 'weekday']);
            $table->index(['tenant_id', 'branch_id']);
        });

        Schema::create('branch_holidays', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->date('holiday_date');
            $table->string('name', 100);
            $table->timestamps();

            $table->unique(['branch_id', 'holiday_date']);
            $table->index(['tenant_id', 'branch_id', 'holiday_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('branch_holidays');
        Schema::dropIfExists('branch_working_hours');
    }
};
