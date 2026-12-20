<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('user_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('full_name')->nullable();
            $table->date('date_of_birth')->nullable();
            $table->string('country', 80)->nullable();
            $table->string('region', 80)->nullable();
            $table->string('timezone', 64)->default('UTC');
            $table->text('bio')->nullable();
            $table->foreignId('preferred_game_id')->nullable()->constrained('games')->nullOnDelete();
            $table->string('gaming_platform')->nullable();
            $table->string('in_game_username')->nullable();
            $table->string('in_game_id')->nullable();
            $table->string('profile_visibility', 20)->default('public');
            $table->json('settings')->nullable();
            $table->timestamps();

            $table->index(['country', 'region']);
        });

        Schema::create('user_social_links', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('platform', 40);
            $table->string('url');
            $table->timestamps();

            $table->unique(['user_id', 'platform']);
        });

        Schema::create('follows', function (Blueprint $table) {
            $table->id();
            $table->foreignId('follower_id')->constrained('users')->cascadeOnDelete();
            $table->morphs('followable');
            $table->timestamps();

            $table->unique(['follower_id', 'followable_type', 'followable_id'], 'follows_unique');
        });

        Schema::create('search_histories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('query');
            $table->unsignedInteger('results_count')->default(0);
            $table->timestamps();

            $table->index(['user_id', 'created_at']);
        });

        Schema::create('notification_preferences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('event', 60);
            $table->boolean('in_app')->default(true);
            $table->boolean('email')->default(true);
            $table->boolean('sms')->default(false);
            $table->timestamps();

            $table->unique(['user_id', 'event']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notification_preferences');
        Schema::dropIfExists('search_histories');
        Schema::dropIfExists('follows');
        Schema::dropIfExists('user_social_links');
        Schema::dropIfExists('user_profiles');
    }
};
