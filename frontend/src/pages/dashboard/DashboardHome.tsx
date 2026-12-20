import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BellRing,
  CalendarClock,
  ClipboardList,
  Medal,
  Radio,
  Trophy,
  Users,
  Swords,
} from 'lucide-react';
import { apiGet, apiPage } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { formatDateTime, labelize } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EntityLogo } from '@/components/common/Entity';
import { EmptyState, LoadingState, PageHeader, StatCard } from '@/components/ui/blocks';
import { cn } from '@/lib/cn';
import { participantName } from '@/lib/entities';
import type { GameMatch, Ranking, Registration, Team, TeamInvitation } from '@/types';

interface RankingPayload {
  player: Ranking[];
  teams: Ranking[];
}

export function DashboardHome() {
  const { user, isOrganizer, isAdmin } = useAuth();

  const matches = useQuery({
    queryKey: ['matches', 'mine', 'home'],
    queryFn: () => apiPage<GameMatch>('/matches/mine'),
  });

  const teams = useQuery({
    queryKey: ['teams', 'mine'],
    queryFn: () => apiGet<Team[]>('/teams/mine'),
  });

  const registrations = useQuery({
    queryKey: ['registrations', 'mine', 'home'],
    queryFn: () => apiPage<Registration>('/my/registrations'),
  });

  const rankings = useQuery({
    queryKey: ['rankings', 'me'],
    queryFn: () => apiGet<RankingPayload>('/rankings/me'),
  });

  const invitations = useQuery({
    queryKey: ['team-invitations'],
    queryFn: () => apiGet<TeamInvitation[]>('/team-invitations'),
  });

  const unread = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => apiGet<{ count: number }>('/notifications/unread-count'),
  });

  const allMatches = matches.data?.data ?? [];
  const nextMatch = allMatches.find((match) => ['scheduled', 'ready'].includes(match.status));
  const liveMatch = allMatches.find((match) => match.status === 'live');
  const activeRegistrations = (registrations.data?.data ?? []).filter((registration) =>
    ['pending', 'approved', 'waitlisted'].includes(registration.status),
  );
  const playerRank = rankings.data?.player?.[0];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Dashboard"
        title={`Welcome back, ${user?.name?.split(' ')[0] ?? 'competitor'}`}
        description="Your matches, teams, and competition status at a glance."
        actions={
          <>
            <Link to="/tournaments" className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}>
              Browse tournaments
            </Link>
            {isOrganizer && (
              <Link to="/dashboard/organizer/new" className={cn(buttonVariants({ size: 'sm' }))}>
                Host a tournament
              </Link>
            )}
          </>
        }
      />

      {isAdmin && (
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/dashboard/admin" className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}>
            Admin overview
          </Link>
          <Link to="/dashboard/admin/users" className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}>
            Manage users
          </Link>
          <Link to="/dashboard/admin/logs" className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}>
            Audit logs
          </Link>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Live matches" value={liveMatch ? '1' : '0'} hint={liveMatch ? 'In play now' : 'Nothing live'} icon={Radio} />
        <StatCard label="Teams" value={teams.data?.length ?? '—'} hint="Teams you belong to" icon={Users} />
        <StatCard
          label="Active registrations"
          value={activeRegistrations.length}
          hint={`${registrations.data?.meta?.total ?? 0} total`}
          icon={ClipboardList}
        />
        <StatCard
          label="Player points"
          value={playerRank ? Math.round(playerRank.points) : '—'}
          hint={playerRank ? `Global rank #${playerRank.rank}` : 'Unranked'}
          icon={Medal}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Next match</CardTitle>
            <Swords className="h-4 w-4 text-neon-400" />
          </CardHeader>
          <CardContent>
            {matches.isLoading ? (
              <LoadingState />
            ) : liveMatch || nextMatch ? (
              (() => {
                const match = liveMatch ?? nextMatch!;
                return (
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {match.tournament?.title ?? 'Tournament'}
                      </p>
                      <Badge status={match.status} dot />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {match.label ?? `Round ${match.round}`} · {formatDateTime(match.scheduled_at)}
                    </p>
                    <div className="mt-3 space-y-1.5">
                      {(match.participants ?? []).map((participant) => (
                        <div key={participant.id} className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2">
                          <span className={cn('truncate text-sm', participant.is_winner ? 'font-semibold text-emerald-300' : 'text-slate-200')}>
                            {participant.name ?? participantName(participant.tournament_participant)}
                          </span>
                          <span className="font-display text-base font-bold text-white">{participant.score}</span>
                        </div>
                      ))}
                    </div>
                    <Link to="/dashboard/matches" className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'mt-4')}>
                      Open match console
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                );
              })()
            ) : (
              <EmptyState
                title="No upcoming matches"
                description="Register for a tournament to get scheduled."
                icon={CalendarClock}
                action={
                  <Link to="/tournaments" className={cn(buttonVariants({ size: 'sm' }))}>
                    Find a tournament
                  </Link>
                }
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Rankings</CardTitle>
            <Trophy className="h-4 w-4 text-amber-300" />
          </CardHeader>
          <CardContent className="space-y-2">
            {(rankings.data?.player.length ?? 0) === 0 && (rankings.data?.teams.length ?? 0) === 0 ? (
              <p className="text-sm text-slate-500">Play a verified match to enter the rankings.</p>
            ) : (
              <>
                {rankings.data?.player.slice(0, 3).map((ranking) => (
                  <div key={ranking.id} className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2">
                    <div>
                      <p className="text-sm font-semibold text-white">{ranking.game?.name ?? 'Global'}</p>
                      <p className="text-[11px] text-slate-500">Player · {ranking.scope}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-display text-sm font-bold text-white">#{ranking.rank}</p>
                      <p className="text-[11px] text-slate-500">{Math.round(ranking.points)} pts</p>
                    </div>
                  </div>
                ))}
                {rankings.data?.teams.slice(0, 2).map((ranking) => (
                  <div key={`team-${ranking.id}`} className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2">
                    <div>
                      <p className="text-sm font-semibold text-white">{ranking.subject?.name ?? 'Team'}</p>
                      <p className="text-[11px] text-slate-500">Team · {ranking.game?.name ?? 'Global'}</p>
                    </div>
                    <p className="font-display text-sm font-bold text-white">#{ranking.rank}</p>
                  </div>
                ))}
                <Link to="/rankings" className="inline-flex pt-1 text-xs font-semibold text-volt-300 hover:text-volt-200">
                  Full leaderboards →
                </Link>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Your teams</CardTitle>
            <Link to="/dashboard/teams" className="text-xs font-semibold text-volt-300 hover:text-volt-200">
              Manage
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {(teams.data?.length ?? 0) === 0 ? (
              <p className="text-sm text-slate-500">You are not on a team yet.</p>
            ) : (
              teams.data?.slice(0, 4).map((team) => (
                <div key={team.id} className="flex items-center gap-3 rounded-lg bg-white/[0.03] px-3 py-2">
                  <EntityLogo src={team.logo_url} name={team.name} size="xs" rounded="full" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{team.name}</p>
                    <p className="text-[11px] text-slate-500">{team.game?.name ?? 'Multi-game'}</p>
                  </div>
                  <Badge tone={team.status === 'active' ? 'green' : 'slate'}>{team.roster_locked ? 'Locked' : 'Open'}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Registrations</CardTitle>
            <Link to="/dashboard/registrations" className="text-xs font-semibold text-volt-300 hover:text-volt-200">
              View all
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {activeRegistrations.length === 0 ? (
              <p className="text-sm text-slate-500">No active registrations.</p>
            ) : (
              activeRegistrations.slice(0, 4).map((registration) => (
                <div key={registration.id} className="rounded-lg bg-white/[0.03] px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-white">{registration.tournament?.title ?? 'Tournament'}</p>
                    <Badge status={registration.status} />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {registration.team?.name ?? user?.name} · {labelize(registration.payment_status ?? '')}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Invitations & alerts</CardTitle>
            <BellRing className="h-4 w-4 text-volt-300" />
          </CardHeader>
          <CardContent className="space-y-2">
            <Link to="/dashboard/notifications" className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2.5">
              <span className="text-sm text-slate-300">Unread notifications</span>
              <span className="rounded-full bg-volt-600 px-2 py-0.5 text-xs font-bold text-white">{unread.data?.count ?? 0}</span>
            </Link>
            {(invitations.data?.length ?? 0) > 0 ? (
              invitations.data?.slice(0, 3).map((invitation) => (
                <div key={invitation.id} className="rounded-lg bg-white/[0.03] px-3 py-2">
                  <p className="text-sm font-semibold text-white">{invitation.team?.name ?? 'Team invitation'}</p>
                  <p className="text-[11px] text-slate-500">Invited by {invitation.inviter?.name ?? 'a captain'}</p>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">No pending team invitations.</p>
            )}
            <Link to="/dashboard/teams" className="inline-flex pt-1 text-xs font-semibold text-volt-300 hover:text-volt-200">
              Review invitations →
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
