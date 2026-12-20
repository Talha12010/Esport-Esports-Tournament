<?php

namespace App\Enums;

enum UserRole: string
{
    case SuperAdmin = 'super_admin';
    case Admin = 'admin';
    case Organizer = 'organizer';
    case Referee = 'referee';
    case TeamOwner = 'team_owner';
    case Player = 'player';
    case Spectator = 'spectator';
    case Sponsor = 'sponsor';

    public function label(): string
    {
        return str_replace('_', ' ', ucfirst($this->value));
    }
}
