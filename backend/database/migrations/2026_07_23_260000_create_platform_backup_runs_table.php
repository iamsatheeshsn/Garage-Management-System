<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('platform_backup_runs', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->string('status', 32)->default('pending');
            $table->string('trigger', 32)->default('manual');
            $table->unsignedBigInteger('size_bytes')->nullable();
            $table->string('path', 500)->nullable();
            $table->string('message', 500)->nullable();
            $table->boolean('included_database')->default(true);
            $table->boolean('included_uploads')->default(true);
            $table->foreignId('created_by')->nullable()->constrained('platform_users')->nullOnDelete();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->timestamps();

            $table->index(['status', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_backup_runs');
    }
};
