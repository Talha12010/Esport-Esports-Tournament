import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Expand,
  Minimize,
  Radio,
  Swords,
  Trophy,
  Volleyball,
} from 'lucide-react';
import { apiGet } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatDateTime, labelize } from '@/lib/format';
import { matchParticipantName, participantName } from '@/lib/entities';
import { useRealtimeChannels } from '@/hooks/useRealtimeChannels';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { EntityLogo } from '@/components/common/Entity';
import { StandingsTable } from '@/components/tournament/StandingsTable';
import { ErrorState, LoadingState } from '@/components/ui/blocks';
import { Skeleton } from '@/components/ui/skeleton';
import type { GameMatch, Participant, Standing, Tournament } from '@/types';

interface ScoreboardParticipant {
  id: number;
  match_id: number;
  tournament_participant_id: number;
  side: number;
  score: number;
  placement?: number | null;
  eliminations?: number | null;
  is_winner?: boolean;
  status?: string;
  name?: string;
  tournament_participant?: Participant;
}

interface MatchEventRow {
  id: number;
  type: string;
  payload?: Record<string, unknown> | null;
  occurred_at?: string | null;
  created_at?: string | null;
}

interface MatchScoreboardPayload {
  match: GameMatch;
  tournament: Tournament;
  scoreboard: {
    status: string;
    started_at?: string | null;
    completed_at?: string | null;
    best_of?: number | null;
    rounds: { round_number: number; label?: string | null; started_at?: string | null; ended_at?: string | null }[];
    participants: ScoreboardParticipant[];
    scoring: Record<string, unknown>;
  };
  events: MatchEventRow[];
}

interface TournamentScoreboardPayload {
  tournament: Tournament;
  standings: Standing[];
  live_matches: GameMatch[];
  recent_results: GameMatch[];
  scoring: Record<string, unknown>;
}

function useElapsed(startedAt?: string | null) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!startedAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [startedAt]);

  if (!startedAt) return null;

  const diff = Math.max(0, now - new Date(startedAt).getTime());
  const hours = Math.floor(diff / 3_600_000);
  const minutes = Math.floor((diff % 3_600_000) / 60_000);
  const seconds = Math.floor((diff % 60_000) / 1000);
  const pad = (value: number) => String(value).padStart(2, '0');

  return hours > 0 ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

function FullscreenButton() {
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));

  useEffect(() => {
    const handler = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

  const toggle = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void document.documentElement.requestFullscreen?.();
    }
  };

  return (
    <Button variant="secondary" size="sm" onClick={toggle}>
      {isFullscreen ? <Minimize className="h-4 w-4" /> : <Expand className="h-4 w-4" />}
      {isFullscreen ? 'Exit' : 'Fullscreen'}
    </Button>
  );
}

function TeamPanel({
  participant,
  align,
  winning,
}: {
  participant?: ScoreboardParticipant;
  align: 'left' | 'right';
  winning: boolean;
}) {
  const name = participant ? matchParticipantName(participant) : 'TBD';

  return (
    <div
      className={cn(
        'flex flex-1 items-center gap-4 rounded-2xl border p-4 sm:p-6',
        winning ? 'border-emerald-500/30 bg-emerald-500/[0.07]' : 'border-white/[0.07] bg-white/[0.02]',
        align === 'right' && 'flex-row-reverse text-right',
      )}
    >
      <EntityLogo src={undefined} name={name} size="lg" rounded="full" />
      <div className={cn('min-w-0', align === 'right' && 'items-end')}>
        <p className={cn('truncate font-display text-lg font-bold sm:text-2xl', winning ? 'text-emerald-200' : 'text-white')}>
          {name}
        </p>
        <p className="text-xs text-slate-500">
          {participant?.placement != null ? `Placement #${participant.placement}` : 'Competitor'}
        </p>
      </div>
    </div>
  );
}

function MatchScoreboard({ id }: { id: string }) {
  const query = useQuery({
    queryKey: ['scoreboard', 'match', id],
    queryFn: () => apiGet<MatchScoreboardPayload>(`/matches/${id}/scoreboard`),
    refetchInterval: 10_000,
  });

  useRealtimeChannels(
    [`match.${id}`],
    ['match.updated', 'match.started', 'match.completed', 'match.cancelled', 'match.reopened', 'result.updated'],
    () => void query.refetch(),
  );

  const elapsed = useElapsed(query.data?.scoreboard.started_at);

  useEffect(() => {
    if (query.data) document.title = `${query.data.tournament.title} · Live Scoreboard`;
    return () => {
      document.title = 'ARENA X';
    };
  }, [query.data]);

  if (query.isLoading) {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return <ErrorState message="This scoreboard is unavailable or the match is private." onRetry={() => void query.refetch()} />;
  }

  const { match, tournament, scoreboard, events } = query.data;
  const participants = [...scoreboard.participants].sort((a, b) => a.side - b.side);
  const isLive = scoreboard.status === 'live';
  const topScore = Math.max(0, ...participants.map((participant) => participant.score));

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div className="card-glass p-5">
        <div className="flex flex-col items-center gap-6 sm:flex-row">
          <TeamPanel participant={participants[0]} align="left" winning={Boolean(participants[0]?.is_winner)} />

          <div className="flex flex-col items-center gap-2 px-2">
            <div className="flex items-center gap-3 font-display text-4xl font-bold text-white sm:text-5xl">
              <span className={cn(participants[0]?.is_winner && 'text-emerald-300')}>{participants[0]?.score ?? 0}</span>
              <span className="text-lg text-slate-600">:</span>
              <span className={cn(participants[1]?.is_winner && 'text-emerald-300')}>{participants[1]?.score ?? 0}</span>
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">
              Bo{match.best_of ?? 1}
            </p>
            {isLive ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/15 px-2.5 py-1 text-[11px] font-bold text-red-300">
                <Radio className="h-3 w-3 animate-pulse" />
                LIVE · {elapsed}
              </span>
            ) : (
              <Badge status={match.status} dot />
            )}
          </div>

          <TeamPanel participant={participants[1]} align="right" winning={Boolean(participants[1]?.is_winner)} />
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 border-t border-white/5 pt-4 text-xs text-slate-500">
          <Link to={`/tournaments/${tournament.slug}`} className="inline-flex items-center gap-1.5 hover:text-white">
            <Trophy className="h-3.5 w-3.5 text-volt-400" />
            {tournament.title}
          </Link>
          <span className="inline-flex items-center gap-1.5">
            <Swords className="h-3.5 w-3.5" />
            {match.label ?? `Round ${match.round}`} · Match #{match.id}
          </span>
          <span>{formatDateTime(match.scheduled_at)}</span>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="card-glass p-5">
          <h2 className="inline-flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wide text-slate-300">
            <Swords className="h-4 w-4 text-neon-400" />
            Series progress
          </h2>

          {scoreboard.rounds.length > 0 ? (
            <div className="mt-4 space-y-2">
              {scoreboard.rounds.map((round) => (
                <div
                  key={round.round_number}
                  className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {round.label ?? `Round ${round.round_number}`}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {round.started_at ? formatDateTime(round.started_at) : 'Not started'}
                    </p>
                  </div>
                  {round.ended_at ? (
                    <Badge tone="green" dot>
                      Complete
                    </Badge>
                  ) : round.started_at ? (
                    <Badge tone="red" dot>
                      In play
                    </Badge>
                  ) : (
                    <Badge tone="slate">Waiting</Badge>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-6 text-center text-sm text-slate-500">
              This match is a single game. The series will complete with the first verified result.
            </p>
          )}

          {participants.some((participant) => participant.eliminations != null) && (
            <div className="mt-4 grid grid-cols-2 gap-3">
              {participants.map((participant) => (
                <div key={participant.id} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                  <p className="truncate text-xs font-semibold text-slate-400">{matchParticipantName(participant)}</p>
                  <p className="mt-1 font-display text-2xl font-bold text-white">{participant.eliminations ?? 0}</p>
                  <p className="text-[10px] uppercase tracking-wide text-slate-500">Eliminations</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card-glass p-5">
          <h2 className="inline-flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wide text-slate-300">
            <Volleyball className="h-4 w-4 text-volt-400" />
            Event feed
          </h2>
          <div className="mt-4 space-y-3">
            {events.length === 0 && <p className="text-sm text-slate-500">No events logged yet.</p>}
            {events.slice(0, 12).map((event) => (
              <div key={event.id} className="border-l-2 border-white/10 pl-3">
                <p className="text-xs font-semibold text-white">{labelize(event.type)}</p>
                {typeof event.payload?.note === 'string' && (
                  <p className="mt-0.5 text-xs text-slate-400">{event.payload.note}</p>
                )}
                <p className="mt-0.5 text-[10px] uppercase tracking-wide text-slate-600">
                  {formatDateTime(event.occurred_at ?? event.created_at)}
                </p>
              </div>
            ))}
          </div>
          {topScore > 0 && isLive && (
            <p className="mt-4 rounded-lg bg-white/[0.03] px-3 py-2 text-[11px] text-slate-500">
              Live updates are pushed over WebSockets. If the connection drops, the board refreshes every 10 seconds.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function TournamentScoreboard({ id }: { id: string }) {
  const query = useQuery({
    queryKey: ['scoreboard', 'tournament', id],
    queryFn: () => apiGet<TournamentScoreboardPayload>(`/tournaments/${id}/scoreboard`),
    refetchInterval: 15_000,
  });

  useRealtimeChannels(
    [`tournament.${id}`],
    ['tournament.updated', 'tournament.completed', 'bracket.updated', 'match.updated', 'match.started', 'match.completed', 'result.updated'],
    () => void query.refetch(),
  );

  useEffect(() => {
    if (query.data) document.title = `${query.data.tournament.title} · Live Standings`;
    return () => {
      document.title = 'ARENA X';
    };
  }, [query.data]);

  if (query.isLoading) {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return <ErrorState message="This tournament scoreboard is unavailable or private." onRetry={() => void query.refetch()} />;
  }

  const { tournament, standings, live_matches: liveMatches, recent_results: recentResults } = query.data;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div className="card-glass flex flex-col items-center gap-4 p-6 text-center">
        <EntityLogo src={tournament.logo_url} name={tournament.title} size="lg" />
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-volt-400">
            {tournament.game?.name ?? 'ARENA X'} · Live standings
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">{tournament.title}</h1>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-500">
            <Badge status={tournament.status} dot />
            <span>{tournament.format ? labelize(tournament.format) : 'Tournament'}</span>
            <span>{tournament.region ?? 'Global'}</span>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-arena-850/70">
          <div className="border-b border-white/5 p-5">
            <h2 className="inline-flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wide text-slate-300">
              <Trophy className="h-4 w-4 text-amber-300" />
              Standings
            </h2>
          </div>
          <StandingsTable standings={standings} />
        </div>

        <div className="space-y-4">
          <div className="card-glass p-5">
            <h2 className="inline-flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wide text-slate-300">
              <Radio className="h-4 w-4 animate-pulse text-red-400" />
              Live matches
            </h2>
            <div className="mt-3 space-y-2">
              {liveMatches.length === 0 && <p className="text-sm text-slate-500">No matches in play.</p>}
              {liveMatches.map((match) => (
                <Link
                  key={match.id}
                  to={`/scoreboard/match/${match.id}`}
                  className="block rounded-xl border border-red-500/20 bg-red-500/[0.04] p-3 transition hover:border-red-500/40"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span>{match.label ?? `Round ${match.round}`}</span>
                    <Badge status={match.status} dot />
                  </div>
                  <div className="mt-1.5 space-y-0.5">
                    {(match.participants ?? []).map((participant) => (
                      <div key={participant.id} className="flex items-center justify-between gap-2 text-sm">
                        <span className="truncate text-slate-200">{matchParticipantName(participant)}</span>
                        <span className="font-display font-bold text-white">{participant.score}</span>
                      </div>
                    ))}
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <div className="card-glass p-5">
            <h2 className="font-display text-sm font-bold uppercase tracking-wide text-slate-300">Recent results</h2>
            <div className="mt-3 space-y-2">
              {recentResults.length === 0 && <p className="text-sm text-slate-500">No completed matches yet.</p>}
              {recentResults.map((match) => {
                const winner = participantName(match.winner);
                return (
                  <Link
                    key={match.id}
                    to={`/scoreboard/match/${match.id}`}
                    className="block rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 transition hover:border-white/15"
                  >
                    <p className="text-[11px] uppercase tracking-wide text-slate-500">
                      {match.label ?? `Round ${match.round}`}
                    </p>
                    <p className="mt-0.5 truncate text-sm font-semibold text-white">{winner} won</p>
                    <p className="text-[11px] text-slate-500">{formatDateTime(match.completed_at)}</p>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ScoreboardPage() {
  const { type = 'match', id = '' } = useParams();

  const title = useMemo(() => (type === 'tournament' ? 'Tournament scoreboard' : 'Match scoreboard'), [type]);

  if (type !== 'match' && type !== 'tournament') {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-20">
        <ErrorState message="Unknown scoreboard type. Use /scoreboard/match/{id} or /scoreboard/tournament/{id}." />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-arena-950 px-4 py-6 sm:px-6">
      <div className="mx-auto mb-8 flex w-full max-w-5xl flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to={type === 'match' ? '/live' : '/tournaments'}
            className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
          <div className="hidden h-6 w-px bg-white/10 sm:block" />
          <div className="hidden sm:block">
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-volt-400">ARENA X · {title}</p>
            <p className="font-display text-sm font-semibold text-white">Broadcast view</p>
          </div>
        </div>
        <FullscreenButton />
      </div>

      {type === 'match' ? <MatchScoreboard id={id} /> : <TournamentScoreboard id={id} />}

      <p className="mx-auto mt-10 w-full max-w-5xl text-center text-[10px] uppercase tracking-[0.2em] text-slate-700">
        Powered by ARENA X
      </p>
    </div>
  );
}
