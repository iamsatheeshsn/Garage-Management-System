<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('roles', function (Blueprint $table) {
            $table->string('realm', 20)->default('tenant')->after('uuid');
            $table->string('tenant_key', 64)->nullable()->after('realm');
        });

        // Backfill tenant roles
        DB::table('roles')->orderBy('id')->each(function ($role) {
            DB::table('roles')->where('id', $role->id)->update([
                'realm' => 'tenant',
                'tenant_key' => 't:'.$role->tenant_id,
            ]);
        });

        Schema::table('roles', function (Blueprint $table) {
            $table->dropForeign(['tenant_id']);
            $table->dropUnique(['tenant_id', 'code']);
        });

        Schema::table('roles', function (Blueprint $table) {
            $table->unsignedBigInteger('tenant_id')->nullable()->change();
            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->string('tenant_key', 64)->nullable(false)->change();
            $table->unique(['tenant_key', 'code']);
            $table->index(['realm', 'code']);
        });

        // Normalize legacy platform user role codes
        DB::table('platform_users')
            ->where('role', 'super_admin')
            ->update(['role' => 'platform_owner']);

        DB::table('platform_users')
            ->whereIn('role', ['support', 'support_agent'])
            ->update(['role' => 'platform_user']);
    }

    public function down(): void
    {
        DB::table('roles')->where('realm', 'platform')->delete();

        Schema::table('roles', function (Blueprint $table) {
            $table->dropUnique(['tenant_key', 'code']);
            $table->dropIndex(['realm', 'code']);
            $table->dropForeign(['tenant_id']);
        });

        // Remove platform rows before making tenant_id required again
        DB::table('roles')->whereNull('tenant_id')->delete();

        Schema::table('roles', function (Blueprint $table) {
            $table->unsignedBigInteger('tenant_id')->nullable(false)->change();
            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->unique(['tenant_id', 'code']);
            $table->dropColumn(['realm', 'tenant_key']);
        });

        DB::table('platform_users')
            ->where('role', 'platform_owner')
            ->update(['role' => 'super_admin']);

        DB::table('platform_users')
            ->where('role', 'platform_user')
            ->update(['role' => 'support']);
    }
};
