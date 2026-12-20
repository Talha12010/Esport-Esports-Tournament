<?php

use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('App.Models.User.{id}', function ($user, $id) {
    return (string) $user->id === (string) $id;
});

Broadcast::channel('team.{teamId}', function ($user, $teamId) {
    return $user->isAdministrator()
        || \App\Models\Team::whereKey($teamId)
            ->whereHas('activeMembers', fn ($query) => $query->where('user_id', $user->id))
            ->exists();
});
