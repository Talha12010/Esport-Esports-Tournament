import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Radio, Swords, Trophy } from 'lucide-react';
import { apiGet } from '@/lib/api';
import { cn } from '@/lib/cn';
import { matchParticipantName } from '@/lib/entities';
import { useRealtimeChannels } from '@/hooks/useRealtimeChannels';
import { EntityLogo } from '@/components/common/Entity';
import { ErrorState } from '@/components/ui/blocks';
import type { BroadcastOverlay, MatchParticipant } from '@/types';

export function OverlayPage() {
  const { token = '' } = useParams();

  const query = useQuery({
    queryKey: ['overlay', token],
    queryFn: () => apiGet<BroadcastOverlay>(`/overlays/${token}`),
    refetchInterval: 12_000,
    retry: false,
  });

  useRealtimeChannels(
    [query.data?.match_id ? `match.${query.data.match_id}` : `tournament.${query.data?.tournament_id ?? ''}`],
    ['match.updated', 'match.started', 'match.completed', 'result.updated', 'tournament.updated', 'bracket.updated'],
    () => void query.refetch(),
  );

  useEffect(() => {
    const previous = document.body.style.background;
    document.body.style.background = 'transparent';
    document.title = 'ARENA X Overlay';
    return () => {
      document.body.style.background = previous;
    };
  }, []);

  if (query.isLoading) {
    return <div className="min-h-screen bg-transparent" />;
  }

  if (query.isError || !query.data) {
    return (
      <div className="mx-auto flex min-h-screen max-w-xl items-center px-4">
        <ErrorState message="This overlay is inactive or the token is invalid." />
      </div>
    );
  }

  const overlay = query.data;
  const match = overlay.match;
  const tournament = overlay.tournament ?? match?.tournament;
  const layout = overlay.layout ?? {};
  const showScores = layout.show_scores !== false;
  const showLogos = layout.show_logos !== false;
  const participants = [...(match?.participants ?? [])].sort((a, b) => a.side - b.side);
  const isLight = overlay.theme === 'light';
  const isNeon = overlay.theme === 'neon';

  return (
    <div className="relative min-h-screen bg-transparent p-4">
      <Link
        to={tournament ? `/tournaments/${tournament.slug}` : '/'}
        className={cn(
          'pointer-events-auto absolute left-4 top-4 inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 backdrop-blur-md transition hover:opacity-90',
          isLight ? 'bg-white/90 text-arena-950' : 'bg-black/55 text-white',
        )}
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-volt-600 to-neon-500">
          <Swords className="h-3.5 w-3.5 text-white" />
        </span>
        <span className="font-display text-xs font-bold tracking-wide">ARENA X</span>
      </Link>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 flex justify-center px-4 pb-6">
        <div
          className={cn(
            'w-full max-w-3xl overflow-hidden rounded-xl border shadow-2xl backdrop-blur-md',
            isLight
              ? 'border-black/10 bg-white/95 text-arena-950'
              : isNeon
                ? 'border-neon-400/50 bg-arena-950/90 shadow-[0_0_40px_rgba(34,211,238,0.2)]'
                : 'border-white/10 bg-arena-950/92',
          )}
        >
          <div
            className={cn(
              'h-1 w-full',
              isNeon ? 'bg-gradient-to-r from-volt-500 via-neon-400 to-volt-500' : 'bg-gradient-to-r from-volt-600 to-neon-500',
            )}
          />

          <div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <div className="flex min-w-0 items-center gap-3">
              {showLogos && <EntityLogo src={tournament?.logo_url} name={tournament?.title ?? 'ARENA X'} size="sm" />}
              <div className="min-w-0">
                <p
                  className={cn(
                    'inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em]',
                    isLight ? 'text-slate-500' : 'text-volt-400',
                  )}
                >
                  <Trophy className="h-3 w-3" />
                  {overlay.name}
                </p>
                <p className={cn('truncate font-display text-base font-bold', isLight ? 'text-arena-950' : 'text-white')}>
                  {tournament?.title ?? 'ARENA X Tournament'}
                </p>
                {match && (
                  <p className={cn('truncate text-xs', isLight ? 'text-slate-500' : 'text-slate-400')}>
                    {match.label ?? `Round ${match.round}`} · Bo{match.best_of ?? 1}
                  </p>
                )}
              </div>
            </div>

            {match && showScores ? (
              <div className="flex flex-col gap-1.5 sm:items-end">
                {participants.length > 0 ? (
                  participants.map((participant) => (
                    <div
                      key={participant.id}
                      className={cn(
                        'flex items-center gap-2.5 rounded-lg px-2 py-1',
                        isLight ? 'bg-black/[0.04]' : 'bg-white/[0.05]',
                      )}
                    >
                      {showLogos && (
                        <EntityLogo
                          src={
                            participant.tournament_participant?.team?.logo_url ??
                            participant.tournament_participant?.user?.avatar_url
                          }
                          name={matchParticipantName(participant)}
                          size="xs"
                          rounded="full"
                        />
                      )}
                      <span
                        className={cn(
                          'max-w-40 truncate text-sm font-semibold',
                          isLight ? 'text-arena-950' : 'text-white',
                          participant.is_winner && 'text-emerald-400',
                        )}
                      >
                        {matchParticipantName(participant)}
                      </span>
                      <span
                        className={cn(
                          'min-w-7 rounded px-1.5 py-0.5 text-center font-display text-sm font-bold tabular-nums',
                          isLight ? 'bg-black/10 text-arena-950' : 'bg-white/10 text-white',
                        )}
                      >
                        {participant.score}
                      </span>
                    </div>
                  ))
                ) : (
                  <span className={cn('text-xs', isLight ? 'text-slate-500' : 'text-slate-500')}>
                    Participants to be decided
                  </span>
                )}
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/15 px-2.5 py-1 text-[11px] font-bold text-red-300">
                <Radio className="h-3 w-3 animate-pulse" />
                LIVE
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
