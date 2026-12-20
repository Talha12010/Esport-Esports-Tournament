<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('player_statistics', function (Blueprint $table) {
            $table->unsignedInteger('draws')->default(0)->after('losses');
        });

        Schema::table('team_statistics', function (Blueprint $table) {
            $table->unsignedInteger('draws')->default(0)->after('losses');
        });
    }

    public function down(): void
    {
        Schema::table('player_statistics', function (Blueprint $table) {
            $table->dropColumn('draws');
        });

        Schema::table('team_statistics', function (Blueprint $table) {
            $table->dropColumn('draws');
        });
    }
};
