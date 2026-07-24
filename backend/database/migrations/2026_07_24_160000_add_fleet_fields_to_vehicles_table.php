<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vehicles', function (Blueprint $table) {
            $table->string('fleet_unit_code', 40)->nullable()->after('notes');
            $table->string('fleet_status', 20)->nullable()->after('fleet_unit_code'); // active, inactive, in_workshop, retired
            $table->string('assigned_driver', 150)->nullable()->after('fleet_status');
            $table->index(['tenant_id', 'fleet_status']);
        });
    }

    public function down(): void
    {
        Schema::table('vehicles', function (Blueprint $table) {
            $table->dropIndex(['tenant_id', 'fleet_status']);
            $table->dropColumn(['fleet_unit_code', 'fleet_status', 'assigned_driver']);
        });
    }
};
