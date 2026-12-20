<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('brackets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tournament_id')->constrained()->cascadeOnDelete();
            $table->foreignId('stage_id')->nullable()->constrained('tournament_stages')->nullOnDelete();
            $table->string('format', 40);
            $table->json('settings')->nullable();
            $table->foreignId('generated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('generated_at')->nullable();
            $table->timestamps();

            $table->index(['tournament_id', 'stage_id']);
        });

        Schema::create('bracket_nodes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('bracket_id')->constrained()->cascadeOnDelete();
            $table->foreignId('match_id')->nullable()->constrained('matches')->nullOnDelete();
            $table->unsignedSmallInteger('round');
            $table->unsignedSmallInteger('position');
            $table->string('bracket_type', 20)->default('main');
            $table->string('label')->nullable();
            $table->foreignId('next_node_id')->nullable()->constrained('bracket_nodes')->nullOnDelete();
            $table->unsignedTinyInteger('next_slot')->nullable();
            $table->foreignId('source_a_node_id')->nullable()->constrained('bracket_nodes')->nullOnDelete();
            $table->foreignId('source_b_node_id')->nullable()->constrained('bracket_nodes')->nullOnDelete();
            $table->string('source_a_type', 10)->default('winner');
            $table->string('source_b_type', 10)->default('winner');
            $table->string('status', 20)->default('pending');
            $table->timestamps();

            $table->unique(['bracket_id', 'round', 'position', 'bracket_type'], 'bracket_node_unique');
        });

        Schema::create('bracket_advancements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('bracket_node_id')->constrained()->cascadeOnDelete();
            $table->foreignId('match_id')->nullable()->constrained('matches')->nullOnDelete();
            $table->foreignId('tournament_participant_id')->constrained()->cascadeOnDelete();
            $table->unsignedTinyInteger('slot');
            $table->string('advancement_type', 20)->default('winner');
            $table->timestamps();

            $table->unique(['bracket_node_id', 'slot'], 'bracket_advancement_unique');
        });

        Schema::create('standings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tournament_id')->constrained()->cascadeOnDelete();
            $table->foreignId('stage_id')->nullable()->constrained('tournament_stages')->nullOnDelete();
            $table->foreignId('group_id')->nullable()->constrained('tournament_groups')->nullOnDelete();
            $table->foreignId('tournament_participant_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('played')->default(0);
            $table->unsignedInteger('wins')->default(0);
            $table->unsignedInteger('losses')->default(0);
            $table->unsignedInteger('draws')->default(0);
            $table->decimal('points', 10, 2)->default(0);
            $table->integer('score_for')->default(0);
            $table->integer('score_against')->default(0);
            $table->unsignedInteger('placement')->nullable();
            $table->json('meta')->nullable();
            $table->timestamps();

            $table->index(['tournament_id', 'stage_id', 'group_id', 'points']);
        });

        Schema::create('player_statistics', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('game_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('matches_played')->default(0);
            $table->unsignedInteger('wins')->default(0);
            $table->unsignedInteger('losses')->default(0);
            $table->unsignedInteger('eliminations')->default(0);
            $table->unsignedInteger('tournaments_played')->default(0);
            $table->unsignedInteger('tournament_wins')->default(0);
            $table->unsignedInteger('mvp_awards')->default(0);
            $table->integer('points')->default(1000);
            $table->timestamps();

            $table->unique(['user_id', 'game_id']);
            $table->index(['game_id', 'points']);
        });

        Schema::create('team_statistics', function (Blueprint $table) {
            $table->id();
            $table->foreignId('team_id')->constrained()->cascadeOnDelete();
            $table->foreignId('game_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('matches_played')->default(0);
            $table->unsignedInteger('wins')->default(0);
            $table->unsignedInteger('losses')->default(0);
            $table->unsignedInteger('tournaments_played')->default(0);
            $table->unsignedInteger('tournament_wins')->default(0);
            $table->integer('points')->default(1000);
            $table->timestamps();

            $table->unique(['team_id', 'game_id']);
            $table->index(['game_id', 'points']);
        });

        Schema::create('rankings', function (Blueprint $table) {
            $table->id();
            $table->string('subject_type', 20);
            $table->unsignedBigInteger('subject_id');
            $table->foreignId('game_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('scope', 20)->default('global');
            $table->string('scope_value')->default('');
            $table->integer('points')->default(1000);
            $table->unsignedInteger('rank')->nullable();
            $table->unsignedInteger('previous_rank')->nullable();
            $table->unsignedInteger('matches_played')->default(0);
            $table->unsignedInteger('wins')->default(0);
            $table->unsignedInteger('losses')->default(0);
            $table->timestamps();

            $table->index(['subject_type', 'game_id', 'scope', 'scope_value', 'points']);
            $table->unique(['subject_type', 'subject_id', 'game_id', 'scope', 'scope_value'], 'ranking_unique');
        });

        Schema::create('ranking_history', function (Blueprint $table) {
            $table->id();
            $table->string('subject_type', 20);
            $table->unsignedBigInteger('subject_id');
            $table->foreignId('game_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('scope', 20)->default('global');
            $table->string('scope_value')->default('');
            $table->integer('points')->default(1000);
            $table->unsignedInteger('rank')->nullable();
            $table->timestamp('recorded_at')->useCurrent();
            $table->timestamps();

            $table->index(['subject_type', 'game_id', 'recorded_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ranking_history');
        Schema::dropIfExists('rankings');
        Schema::dropIfExists('team_statistics');
        Schema::dropIfExists('player_statistics');
        Schema::dropIfExists('standings');
        Schema::dropIfExists('bracket_advancements');
        Schema::dropIfExists('bracket_nodes');
        Schema::dropIfExists('brackets');
    }
};
