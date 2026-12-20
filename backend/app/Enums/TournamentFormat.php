<?php

namespace App\Enums;

enum TournamentFormat: string
{
    case SingleElimination = 'single_elimination';
    case DoubleElimination = 'double_elimination';
    case RoundRobin = 'round_robin';
    case Swiss = 'swiss';
    case GroupStage = 'group_stage';
    case GroupPlayoffs = 'group_playoffs';
    case League = 'league';
    case BattleRoyale = 'battle_royale';
    case Custom = 'custom';

    public static function values(): array
    {
        return array_map(fn (self $case) => $case->value, self::cases());
    }

    public function label(): string
    {
        return str_replace('_', ' ', ucfirst($this->value));
    }

    public function isBracket(): bool
    {
        return in_array($this, [self::SingleElimination, self::DoubleElimination], true);
    }
}
