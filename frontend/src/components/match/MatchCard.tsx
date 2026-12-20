import { Link } from 'react-router-dom';
import { Clock, Radio, Trophy } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { matchParticipantName } from '@/lib/entities';
import type { GameMatch } from '@/types';

export function MatchCard({ match, className }: { match: GameMatch; className?: string }) {
  const participants = [...(match.participants ?? [])].sort((a, b) => a.side - b.side);

  return (
    <Link
      to={`/scoreboard/match/${match.id}`}
      className={cn(
        'group block rounded-xl border border-white/[0.07] bg-arena-850/80 p-4 transition hover:border-neon-400/30 hover:bg-arena-800/80',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="line-clamp-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
          {match.tournament?.title ?? `Match #${match.id}`}
        </p>
        <Badge status={match.status} dot />
      </div>

      <div className="mt-3 space-y-2">
        {participants.length === 0 && (
          <p className="text-sm text-slate-500">Participants to be decided</p>
        )}
        {participants.map((participant) => {
          const isWinner = participant.is_winner;
          return (
            <div
              key={participant.id}
              className={cn(
                'flex items-center justify-between gap-3 rounded-lg px-2 py-1.5',
                isWinner ? 'bg-emerald-500/[0.08]' : 'bg-white/[0.02]',
              )}
            >
              <span className={cn('truncate text-sm', isWinner ? 'font-semibold text-emerald-200' : 'text-slate-200')}>
                {matchParticipantName(participant)}
              </span>
              <span
                className={cn(
                  'min-w-8 rounded-md px-1.5 py-0.5 text-center font-display text-sm font-bold',
                  isWinner ? 'bg-emerald-500/20 text-emerald-200' : 'bg-white/[0.05] text-slate-300',
                )}
              >
                {participant.score}
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/5 pt-2.5 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          {match.status === 'live' ? (
            <>
              <Radio className="h-3.5 w-3.5 animate-pulse text-red-400" />
              <span className="text-red-300">Live now</span>
            </>
          ) : (
            <>
              <Clock className="h-3.5 w-3.5" />
              {formatDateTime(match.scheduled_at)}
            </>
          )}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Trophy className="h-3.5 w-3.5" />
          {match.best_of ? `Bo${match.best_of}` : match.format?.toUpperCase()}
        </span>
      </div>
    </Link>
  );
}
