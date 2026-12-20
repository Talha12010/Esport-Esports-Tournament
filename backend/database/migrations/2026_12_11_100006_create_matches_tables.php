<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('matches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tournament_id')->constrained()->cascadeOnDelete();
            $table->foreignId('stage_id')->nullable()->constrained('tournament_stages')->nullOnDelete();
            $table->foreignId('group_id')->nullable()->constrained('tournament_groups')->nullOnDelete();
            $table->unsignedSmallInteger('round')->default(1);
            $table->unsignedSmallInteger('position')->nullable();
            $table->string('bracket_type', 20)->default('main');
            $table->string('label')->nullable();
            $table->string('format', 10)->default('bo1');
            $table->unsignedTinyInteger('best_of')->default(1);
            $table->timestamp('scheduled_at')->nullable();
            $table->string('timezone', 64)->default('UTC');
            $table->string('location')->nullable();
            $table->text('room_credentials')->nullable();
            $table->string('status', 30)->default('scheduled');
            $table->foreignId('referee_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('winner_participant_id')->nullable()->constrained('tournament_participants')->nullOnDelete();
            $table->foreignId('next_match_id')->nullable()->constrained('matches')->nullOnDelete();
            $table->foreignId('loser_next_match_id')->nullable()->constrained('matches')->nullOnDelete();
            $table->boolean('is_reset_final')->default(false);
            $table->json('metadata')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['tournament_id', 'status']);
            $table->index(['tournament_id', 'scheduled_at']);
            $table->index(['stage_id', 'round']);
        });

        Schema::create('match_referees', function (Blueprint $table) {
            $table->id();
            $table->foreignId('match_id')->constrained('matches')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('role', 30)->default('referee');
            $table->foreignId('assigned_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['match_id', 'user_id']);
        });

        Schema::create('match_participants', function (Blueprint $table) {
            $table->id();
            $table->foreignId('match_id')->constrained('matches')->cascadeOnDelete();
            $table->foreignId('tournament_participant_id')->constrained()->cascadeOnDelete();
            $table->unsignedTinyInteger('side')->nullable();
            $table->integer('score')->default(0);
            $table->unsignedSmallInteger('placement')->nullable();
            $table->unsignedInteger('eliminations')->default(0);
            $table->boolean('is_winner')->default(false);
            $table->string('status', 20)->default('active');
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->unique(['match_id', 'tournament_participant_id'], 'match_participant_unique');
        });

        Schema::create('match_rounds', function (Blueprint $table) {
            $table->id();
            $table->foreignId('match_id')->constrained('matches')->cascadeOnDelete();
            $table->unsignedSmallInteger('round_number');
            $table->string('map')->nullable();
            $table->string('status', 20)->default('pending');
            $table->timestamp('started_at')->nullable();
            $table->timestamp('ended_at')->nullable();
            $table->timestamps();

            $table->unique(['match_id', 'round_number']);
        });

        Schema::create('match_scores', function (Blueprint $table) {
            $table->id();
            $table->foreignId('match_id')->constrained('matches')->cascadeOnDelete();
            $table->foreignId('match_round_id')->nullable()->constrained('match_rounds')->cascadeOnDelete();
            $table->foreignId('match_participant_id')->constrained()->cascadeOnDelete();
            $table->integer('score')->default(0);
            $table->unsignedSmallInteger('placement')->nullable();
            $table->unsignedInteger('eliminations')->default(0);
            $table->decimal('points', 8, 2)->default(0);
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->index(['match_id', 'match_participant_id']);
        });

        Schema::create('match_results', function (Blueprint $table) {
            $table->id();
            $table->foreignId('match_id')->constrained('matches')->cascadeOnDelete();
            $table->foreignId('submitted_by')->constrained('users')->cascadeOnDelete();
            $table->foreignId('submitted_participant_id')->nullable()->constrained('tournament_participants')->nullOnDelete();
            $table->string('status', 20)->default('submitted');
            $table->foreignId('winner_participant_id')->nullable()->constrained('tournament_participants')->nullOnDelete();
            $table->json('payload')->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('verified_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('verified_at')->nullable();
            $table->timestamp('locked_at')->nullable();
            $table->timestamps();

            $table->index(['match_id', 'status']);
        });

        Schema::create('result_verifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('match_result_id')->constrained('match_results')->cascadeOnDelete();
            $table->foreignId('actor_id')->constrained('users')->cascadeOnDelete();
            $table->string('action', 20);
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        Schema::create('match_evidence', function (Blueprint $table) {
            $table->id();
            $table->foreignId('match_id')->constrained('matches')->cascadeOnDelete();
            $table->foreignId('match_result_id')->nullable()->constrained('match_results')->cascadeOnDelete();
            $table->foreignId('uploaded_by')->constrained('users')->cascadeOnDelete();
            $table->string('disk', 20)->default('local');
            $table->string('path');
            $table->string('original_name')->nullable();
            $table->string('mime_type')->nullable();
            $table->unsignedBigInteger('size')->default(0);
            $table->string('checksum', 64)->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['match_id', 'created_at']);
        });

        Schema::create('match_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('match_id')->constrained('matches')->cascadeOnDelete();
            $table->string('type', 50);
            $table->json('payload')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('occurred_at')->useCurrent();
            $table->timestamps();

            $table->index(['match_id', 'created_at']);
            $table->index(['type', 'occurred_at']);
        });

        Schema::create('match_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('match_id')->constrained('matches')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->text('body');
            $table->boolean('is_announcement')->default(false);
            $table->timestamps();

            $table->index(['match_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('match_messages');
        Schema::dropIfExists('match_events');
        Schema::dropIfExists('match_evidence');
        Schema::dropIfExists('result_verifications');
        Schema::dropIfExists('match_results');
        Schema::dropIfExists('match_scores');
        Schema::dropIfExists('match_rounds');
        Schema::dropIfExists('match_participants');
        Schema::dropIfExists('match_referees');
        Schema::dropIfExists('matches');
    }
};
