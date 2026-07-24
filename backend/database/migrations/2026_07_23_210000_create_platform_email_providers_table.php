<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('platform_email_providers', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->string('code', 40)->unique();
            $table->string('name', 120);
            $table->string('description', 500)->nullable();
            $table->string('driver', 30)->default('smtp'); // smtp|sendgrid|mailgun|ses|postmark|resend|log
            $table->string('host', 191)->nullable();
            $table->unsignedSmallInteger('port')->nullable();
            $table->string('encryption', 20)->nullable(); // tls|ssl|null
            $table->string('username', 191)->nullable();
            $table->text('password')->nullable(); // encrypted
            $table->text('api_key')->nullable(); // encrypted
            $table->string('api_domain', 191)->nullable(); // mailgun domain / ses region
            $table->string('from_email', 191);
            $table->string('from_name', 120)->nullable();
            $table->string('reply_to', 191)->nullable();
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
        Schema::dropIfExists('platform_email_providers');
    }
};
