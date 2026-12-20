<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('games', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('slug')->unique();
            $table->string('logo_url')->nullable();
            $table->string('banner_url')->nullable();
            $table->text('description')->nullable();
            $table->string('game_type', 30)->default('other');
            $table->unsignedTinyInteger('team_size')->default(1);
            $table->unsignedTinyInteger('min_roster')->default(1);
            $table->unsignedTinyInteger('max_roster')->default(5);
            $table->json('platforms')->nullable();
            $table->json('positions')->nullable();
            $table->json('match_types')->nullable();
            $table->string('scoring_type', 30)->default('head_to_head');
            $table->boolean('is_active')->default(true);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
            $table->softDeletes();

            $table->index(['is_active', 'sort_order']);
        });

        Schema::create('game_platforms', function (Blueprint $table) {
            $table->id();
            $table->foreignId('game_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('slug');
            $table->timestamps();

            $table->unique(['game_id', 'slug']);
        });

        Schema::create('game_scoring_configs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('game_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->json('config');
            $table->boolean('is_default')->default(false);
            $table->timestamps();

            $table->index(['game_id', 'is_default']);
        });

        Schema::create('game_rules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('game_id')->constrained()->cascadeOnDelete();
            $table->string('section')->default('general');
            $table->string('title');
            $table->text('content');
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('game_player_fields', function (Blueprint $table) {
            $table->id();
            $table->foreignId('game_id')->constrained()->cascadeOnDelete();
            $table->string('key');
            $table->string('label');
            $table->string('type', 20)->default('text');
            $table->boolean('required')->default(false);
            $table->json('options')->nullable();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();

            $table->unique(['game_id', 'key']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('game_player_fields');
        Schema::dropIfExists('game_rules');
        Schema::dropIfExists('game_scoring_configs');
        Schema::dropIfExists('game_platforms');
        Schema::dropIfExists('games');
    }
};
