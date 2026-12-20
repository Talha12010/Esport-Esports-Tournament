<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tournaments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('organizer_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('game_id')->constrained()->cascadeOnDelete();
            $table->string('title');
            $table->string('slug')->unique();
            $table->text('description')->nullable();
            $table->string('logo_url')->nullable();
            $table->string('banner_url')->nullable();
            $table->string('region', 80)->nullable();
            $table->string('platform', 80)->nullable();
            $table->string('category', 40)->default('open');
            $table->string('participant_type', 20)->default('team');
            $table->string('format', 40)->default('single_elimination');
            $table->string('status', 30)->default('draft');
            $table->unsignedInteger('max_participants')->default(16);
            $table->unsignedInteger('min_participants')->default(2);
            $table->unsignedInteger('reserve_slots')->default(0);
            $table->timestamp('registration_starts_at')->nullable();
            $table->timestamp('registration_ends_at')->nullable();
            $table->timestamp('starts_at')->nullable();
            $table->timestamp('ends_at')->nullable();
            $table->decimal('entry_fee', 10, 2)->default(0);
            $table->string('currency', 3)->default('USD');
            $table->decimal('prize_pool', 12, 2)->default(0);
            $table->json('prize_distribution')->nullable();
            $table->foreignId('scoring_config_id')->nullable()->constrained('game_scoring_configs')->nullOnDelete();
            $table->json('settings')->nullable();
            $table->text('rules_summary')->nullable();
            $table->boolean('is_featured')->default(false);
            $table->timestamp('published_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['status', 'starts_at']);
            $table->index(['game_id', 'status']);
            $table->index(['region', 'platform']);
        });

        Schema::create('tournament_stages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tournament_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('format', 40);
            $table->unsignedSmallInteger('sort_order')->default(1);
            $table->json('settings')->nullable();
            $table->string('status', 20)->default('draft');
            $table->timestamps();

            $table->index(['tournament_id', 'sort_order']);
        });

        Schema::create('tournament_groups', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tournament_id')->constrained()->cascadeOnDelete();
            $table->foreignId('stage_id')->constrained('tournament_stages')->cascadeOnDelete();
            $table->string('name');
            $table->unsignedSmallInteger('sort_order')->default(1);
            $table->timestamps();

            $table->index(['tournament_id', 'stage_id']);
        });

        Schema::create('tournament_registrations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tournament_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('team_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('registered_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('status', 20)->default('pending');
            $table->unsignedInteger('seed')->nullable();
            $table->json('roster')->nullable();
            $table->string('payment_status', 20)->default('not_required');
            $table->text('notes')->nullable();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->timestamps();

            $table->unique(['tournament_id', 'team_id']);
            $table->unique(['tournament_id', 'user_id']);
            $table->index(['tournament_id', 'status']);
        });

        Schema::create('tournament_participants', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tournament_id')->constrained()->cascadeOnDelete();
            $table->foreignId('registration_id')->nullable()->constrained('tournament_registrations')->nullOnDelete();
            $table->string('participant_type', 20);
            $table->foreignId('user_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('team_id')->nullable()->constrained()->cascadeOnDelete();
            $table->unsignedInteger('seed')->nullable();
            $table->foreignId('stage_id')->nullable()->constrained('tournament_stages')->nullOnDelete();
            $table->foreignId('group_id')->nullable()->constrained('tournament_groups')->nullOnDelete();
            $table->string('status', 20)->default('active');
            $table->timestamps();

            $table->unique(['tournament_id', 'team_id']);
            $table->unique(['tournament_id', 'user_id']);
            $table->index(['tournament_id', 'status']);
        });

        Schema::create('tournament_rules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tournament_id')->constrained()->cascadeOnDelete();
            $table->string('section', 60)->default('general');
            $table->string('title');
            $table->text('content');
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('tournament_announcements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tournament_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('title');
            $table->text('body');
            $table->boolean('is_pinned')->default(false);
            $table->timestamps();

            $table->index(['tournament_id', 'created_at']);
        });

        Schema::create('tournament_prize_distributions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tournament_id')->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('placement');
            $table->string('label');
            $table->decimal('amount', 12, 2)->default(0);
            $table->decimal('percentage', 5, 2)->nullable();
            $table->string('currency', 3)->default('USD');
            $table->string('status', 20)->default('pending');
            $table->timestamps();

            $table->unique(['tournament_id', 'placement']);
        });

    }

    public function down(): void
    {
        Schema::dropIfExists('tournament_prize_distributions');
        Schema::dropIfExists('tournament_announcements');
        Schema::dropIfExists('tournament_rules');
        Schema::dropIfExists('tournament_participants');
        Schema::dropIfExists('tournament_registrations');
        Schema::dropIfExists('tournament_groups');
        Schema::dropIfExists('tournament_stages');
        Schema::dropIfExists('tournaments');
    }
};
