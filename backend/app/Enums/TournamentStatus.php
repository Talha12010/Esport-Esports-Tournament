<?php

namespace App\Enums;

enum TournamentStatus: string
{
    case Draft = 'draft';
    case Private = 'private';
    case RegistrationOpen = 'registration_open';
    case RegistrationClosed = 'registration_closed';
    case Published = 'published';
    case Live = 'live';
    case Completed = 'completed';
    case Suspended = 'suspended';
    case Cancelled = 'cancelled';

    public function isPubliclyVisible(): bool
    {
        return ! in_array($this, [self::Draft, self::Private], true);
    }

    public function acceptsRegistrations(): bool
    {
        return $this === self::RegistrationOpen;
    }
}
