import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  Coins,
  Gamepad2,
  Globe2,
  MapPin,
  Megaphone,
  Radio,
  Trophy,
  Users,
} from 'lucide-react';
import { apiGet, apiPage, apiPost, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatCurrency, formatDateTime, labelize } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { participantName } from '@/lib/entities';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EntityLogo } from '@/components/common/Entity';
import { Input, Label, Select } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Tabs } from '@/components/ui/tabs';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/ui/blocks';
import { BracketView } from '@/components/tournament/BracketView';
import { StandingsTable } from '@/components/tournament/StandingsTable';
import { MatchCard } from '@/components/match/MatchCard';
import type {
  Bracket,
  GameMatch,
  Participant,
  Registration,
  Standing,
  Team,
  Tournament,
} from '@/types';

interface TournamentShowPayload {
  tournament: Tournament;
  can_manage: boolean;
  my_registration: Registration | null;
  standings: Standing[];
}

export function TournamentDetail() {
  const { slug = '' } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('overview');
  const [registerOpen, setRegisterOpen] = useState(false);
  const [teamId, setTeamId] = useState('');

  const tournamentQuery = useQuery({
    queryKey: ['tournament', slug],
    queryFn: () => apiGet<TournamentShowPayload>(`/tournaments/${slug}`),
  });

  const payload = tournamentQuery.data;
  const tournament = payload?.tournament;

  const participants = useQuery({
    queryKey: ['tournament', slug, 'participants'],
    queryFn: () => apiGet<Participant[]>(`/tournaments/${tournament?.id}/participants`),
    enabled: Boolean(tournament) && tab === 'participants',
  });

  const bracket = useQuery({
    queryKey: ['tournament', slug, 'bracket'],
    queryFn: () => apiGet<Bracket[]>(`/tournaments/${tournament?.id}/bracket`),
    enabled: Boolean(tournament) && tab === 'bracket',
  });

  const matches = useQuery({
    queryKey: ['tournament', slug, 'matches'],
    queryFn: () => apiPage<GameMatch>(`/tournaments/${tournament?.id}/matches`),
    enabled: Boolean(tournament) && tab === 'matches',
  });

  const myTeams = useQuery({
    queryKey: ['teams', 'mine'],
    queryFn: () => apiGet<Team[]>('/teams/mine'),
    enabled: registerOpen && Boolean(user),
  });

  const eligibleTeams = useMemo(
    () => (myTeams.data ?? []).filter((team) => team.game?.id === tournament?.game_id || !team.game),
    [myTeams.data, tournament?.game_id],
  );

  const register = useMutation({
    mutationFn: () =>
      apiPost<Registration>(`/tournaments/${tournament?.id}/register`, {
        team_id: tournament?.participant_type === 'solo' ? undefined : Number(teamId),
      }),
    onSuccess: (registration) => {
      toast.success('Registration submitted', `Current status: ${labelize(registration.status)}.`);
      setRegisterOpen(false);
      setTeamId('');
      void queryClient.invalidateQueries({ queryKey: ['tournament', slug] });
    },
    onError: (error) => toast.error('Could not register', errorMessage(error)),
  });

  if (tournamentQuery.isLoading) {
    return (
      <div className="container-page py-10">
        <LoadingState />
      </div>
    );
  }

  if (tournamentQuery.isError || !payload || !tournament) {
    return (
      <div className="container-page py-10">
        <ErrorState
          message="This tournament could not be found or is not public."
          onRetry={() => void tournamentQuery.refetch()}
        />
      </div>
    );
  }

  const isOpen = tournament.status === 'registration_open';
  const myStatus = payload.my_registration?.status;
  const registeredCount = tournament.participants_count ?? tournament.registrations_count ?? 0;

  return (
    <div>
      <div className="relative border-b border-white/[0.06]">
        <div className="absolute inset-0 bg-gradient-to-b from-volt-700/20 via-arena-950/60 to-arena-950" />
        {tournament.banner_url && (
          <img src={tournament.banner_url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-20" />
        )}
        <div className="container-page relative py-10">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-5">
              <EntityLogo src={tournament.logo_url} name={tournament.title} size="xl" className="shadow-glow" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge status={tournament.status} dot />
                  <Link to={`/games/${tournament.game?.slug}`} className="text-xs font-semibold text-neon-300 hover:text-neon-200">
                    {tournament.game?.name}
                  </Link>
                  {tournament.is_featured && <Badge tone="violet">Featured</Badge>}
                </div>
                <h1 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">{tournament.title}</h1>
                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1.5"><Trophy className="h-3.5 w-3.5 text-volt-400" />{labelize(tournament.format)}</span>
                  <span className="inline-flex items-center gap-1.5"><Users className="h-3.5 w-3.5 text-neon-400" />{registeredCount}/{tournament.max_participants ?? '∞'} registered</span>
                  <span className="inline-flex items-center gap-1.5"><Gamepad2 className="h-3.5 w-3.5 text-slate-500" />{labelize(tournament.platform)}</span>
                  <span className="inline-flex items-center gap-1.5"><Globe2 className="h-3.5 w-3.5 text-slate-500" />{tournament.region ?? 'Global'}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-start gap-3 lg:items-end">
              <div className="rounded-2xl border border-white/10 bg-arena-900/80 px-5 py-4 text-right">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Prize pool</p>
                <p className="font-display text-2xl font-bold text-white">{formatCurrency(tournament.prize_pool, tournament.currency)}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Entry {Number(tournament.entry_fee) > 0 ? formatCurrency(tournament.entry_fee, tournament.currency) : 'Free'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {user ? (
                  myStatus ? (
                    <Badge tone="cyan" className="h-9 px-3 text-xs">Your registration: {labelize(myStatus)}</Badge>
                  ) : (
                    <Button onClick={() => setRegisterOpen(true)} disabled={!isOpen}>
                      <Trophy className="h-4 w-4" />
                      {isOpen ? 'Register now' : 'Registration closed'}
                    </Button>
                  )
                ) : (
                  <Link to={`/login?next=/tournaments/${tournament.slug}`} className={cn(buttonVariants())}>
                    Log in to register
                  </Link>
                )}
                <Link to={`/scoreboard/tournament/${tournament.id}`} className={cn(buttonVariants({ variant: 'secondary' }))}>
                  <Radio className="h-4 w-4" />
                  Live scoreboard
                </Link>
              </div>
              <div className="text-xs text-slate-500">
                <p className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" />Starts {formatDateTime(tournament.starts_at)}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="container-page py-8">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { id: 'overview', label: 'Overview' },
            { id: 'participants', label: 'Participants', count: tournament.participants?.length ?? registeredCount },
            { id: 'bracket', label: 'Bracket' },
            { id: 'standings', label: 'Standings' },
            { id: 'matches', label: 'Matches' },
          ]}
        />

        <div className="pt-6">
          {tab === 'overview' && (
            <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
              <div className="space-y-6">
                <Card>
                  <CardHeader><CardTitle>About this tournament</CardTitle></CardHeader>
                  <CardContent className="space-y-4">
                    <p className="whitespace-pre-line text-sm leading-relaxed text-slate-300">
                      {tournament.description ?? 'The organizer has not added a description yet.'}
                    </p>
                    {tournament.rules_summary && (
                      <div className="rounded-xl border border-white/5 bg-white/[0.02] p-4">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Rules summary</p>
                        <p className="mt-2 whitespace-pre-line text-sm text-slate-300">{tournament.rules_summary}</p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {(tournament.prize_distributions?.length ?? 0) > 0 && (
                  <Card>
                    <CardHeader><CardTitle>Prize distribution</CardTitle></CardHeader>
                    <CardContent className="space-y-2">
                      {[...(tournament.prize_distributions ?? [])]
                        .sort((a, b) => a.placement - b.placement)
                        .map((distribution) => (
                          <div key={distribution.id} className="flex items-center justify-between rounded-lg border border-white/5 bg-white/[0.02] px-4 py-3">
                            <span className="flex items-center gap-2 text-sm text-slate-300">
                              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-volt-500/15 text-xs font-bold text-volt-300">
                                {distribution.placement}
                              </span>
                              {distribution.label ?? `Placement ${distribution.placement}`}
                            </span>
                            <span className="font-display font-bold text-white">
                              {formatCurrency(distribution.amount, distribution.currency ?? tournament.currency)}
                            </span>
                          </div>
                        ))}
                    </CardContent>
                  </Card>
                )}

                {(tournament.announcements?.length ?? 0) > 0 && (
                  <Card>
                    <CardHeader><CardTitle>Announcements</CardTitle></CardHeader>
                    <CardContent className="space-y-3">
                      {tournament.announcements?.map((announcement) => (
                        <div key={announcement.id} className="rounded-xl border border-white/5 bg-white/[0.02] p-4">
                          <p className="flex items-center gap-2 text-sm font-semibold text-white">
                            <Megaphone className="h-4 w-4 text-volt-400" />
                            {announcement.title}
                          </p>
                          <p className="mt-1 whitespace-pre-line text-sm text-slate-400">{announcement.body}</p>
                          <p className="mt-2 text-[11px] text-slate-600">{formatDateTime(announcement.created_at)}</p>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}
              </div>

              <div className="space-y-4">
                <Card>
                  <CardHeader><CardTitle>Event details</CardTitle></CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <DetailRow icon={CalendarDays} label="Registration opens" value={formatDateTime(tournament.registration_starts_at)} />
                    <DetailRow icon={CalendarDays} label="Registration closes" value={formatDateTime(tournament.registration_ends_at)} />
                    <DetailRow icon={CalendarDays} label="Event starts" value={formatDateTime(tournament.starts_at)} />
                    <DetailRow icon={CalendarDays} label="Event ends" value={formatDateTime(tournament.ends_at)} />
                    <DetailRow icon={MapPin} label="Region" value={tournament.region ?? 'Global'} />
                    <DetailRow icon={Gamepad2} label="Platform" value={labelize(tournament.platform)} />
                    <DetailRow icon={Users} label="Participant type" value={labelize(tournament.participant_type)} />
                    <DetailRow icon={Coins} label="Entry fee" value={Number(tournament.entry_fee) > 0 ? formatCurrency(tournament.entry_fee, tournament.currency) : 'Free'} />
                  </CardContent>
                </Card>

                {tournament.organizer && (
                  <Card>
                    <CardHeader><CardTitle>Organizer</CardTitle></CardHeader>
                    <CardContent className="flex items-center gap-3">
                      <EntityLogo
                        src={tournament.organizer.avatar_url}
                        name={tournament.organizer.name}
                        size="md"
                        rounded="full"
                      />
                      <div>
                        <p className="font-semibold text-white">{tournament.organizer.name}</p>
                        <p className="text-xs text-slate-500">@{tournament.organizer.username}</p>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {payload.can_manage && (
                  <Link to={`/dashboard/organizer/tournaments/${tournament.id}`} className={cn(buttonVariants({ variant: 'secondary' }), 'w-full')}>
                    Manage tournament
                  </Link>
                )}
              </div>
            </div>
          )}

          {tab === 'participants' && (
            participants.isLoading ? <LoadingState /> : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(participants.data ?? []).length === 0 && (
                  <div className="sm:col-span-2 lg:col-span-3">
                    <EmptyState title="No participants yet" description="Approved registrations will show up here." icon={Users} />
                  </div>
                )}
                {(participants.data ?? []).map((participant) => (
                  <div key={participant.id} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-arena-850/70 px-4 py-3">
                    <span className="w-6 text-center font-display text-xs font-bold text-volt-300">
                      {participant.seed ?? '—'}
                    </span>
                    <EntityLogo
                      src={participant.team?.logo_url ?? participant.user?.avatar_url}
                      name={participantName(participant)}
                      size="sm"
                      rounded="full"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">{participantName(participant)}</p>
                      <p className="text-[11px] text-slate-500">{labelize(participant.status)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}

          {tab === 'bracket' && (
            bracket.isLoading ? <LoadingState /> : <BracketView brackets={bracket.data ?? []} />
          )}

          {tab === 'standings' && <StandingsTable standings={payload.standings ?? []} />}

          {tab === 'matches' && (
            matches.isLoading ? <LoadingState /> : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(matches.data?.data ?? []).length === 0 && (
                  <div className="sm:col-span-2 lg:col-span-3">
                    <EmptyState title="No matches scheduled" description="Matches appear once the bracket is generated." icon={Trophy} />
                  </div>
                )}
                {(matches.data?.data ?? []).map((match) => (
                  <MatchCard key={match.id} match={match} />
                ))}
              </div>
            )
          )}
        </div>
      </div>

      <Modal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title="Register for this tournament"
        description={tournament.title}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRegisterOpen(false)}>Cancel</Button>
            <Button
              onClick={() => register.mutate()}
              loading={register.isPending}
              disabled={tournament.participant_type !== 'solo' && !teamId}
            >
              Submit registration
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-white/5 bg-white/[0.02] p-4 text-sm text-slate-300">
            <p className="font-semibold text-white">{labelize(tournament.participant_type)} entry</p>
            <p className="mt-1 text-xs text-slate-400">
              Entry fee:{' '}
              {Number(tournament.entry_fee) > 0
                ? formatCurrency(tournament.entry_fee, tournament.currency)
                : 'Free'}
              . Registration is reviewed by the organizer.
            </p>
          </div>

          {tournament.participant_type !== 'solo' && (
            <div>
              <Label htmlFor="team">Choose your team</Label>
              <Select id="team" value={teamId} onChange={(event) => setTeamId(event.target.value)}>
                <option value="">Select a team…</option>
                {eligibleTeams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </Select>
              {eligibleTeams.length === 0 && (
                <p className="mt-2 text-xs text-amber-300">
                  You need a team for this game. <Link to="/dashboard/teams" className="underline">Create one in your dashboard</Link>.
                </p>
              )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

function DetailRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof CalendarDays;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="inline-flex items-center gap-2 text-xs text-slate-500">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </span>
      <span className="text-right text-xs font-medium text-slate-300">{value}</span>
    </div>
  );
}
