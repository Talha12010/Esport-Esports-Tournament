import { useDeferredValue, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, ShieldCheck, Trophy, Users } from 'lucide-react';
import { apiGet, apiPage } from '@/lib/api';
import { formatDate, labelize } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EntityLogo, SectionHeading } from '@/components/common/Entity';
import { Input, Select } from '@/components/ui/input';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { EmptyState, ErrorState, LoadingState, PageHeader, Pagination } from '@/components/ui/blocks';
import { SkeletonCard } from '@/components/ui/skeleton';
import type { Game, Team } from '@/types';

export function Teams() {
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [game, setGame] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [deferredSearch, game]);

  const games = useQuery({
    queryKey: ['games', 'filter'],
    queryFn: () => apiPage<Game>('/games'),
  });

  const teams = useQuery({
    queryKey: ['teams', { q: deferredSearch, game, page }],
    queryFn: () =>
      apiPage<Team>('/teams', {
        params: { q: deferredSearch || undefined, game: game || undefined, page },
      }),
  });

  return (
    <div className="container-page py-10">
      <PageHeader
        eyebrow="Organizations"
        title="Teams"
        description="Discover rosters, captains, and rosters competing across the circuit."
      />

      <div className="mt-8 grid gap-3 rounded-2xl border border-white/[0.06] bg-arena-850/60 p-4 sm:grid-cols-[1fr_240px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <Input
            className="pl-9"
            placeholder="Search teams…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <Select value={game} onChange={(event) => setGame(event.target.value)}>
          <option value="">All games</option>
          {(games.data?.data ?? []).map((item) => (
            <option key={item.id} value={item.slug}>
              {item.name}
            </option>
          ))}
        </Select>
      </div>

      <div className="mt-8">
        {teams.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <SkeletonCard key={index} />
            ))}
          </div>
        ) : teams.isError ? (
          <ErrorState onRetry={() => void teams.refetch()} />
        ) : (teams.data?.data.length ?? 0) === 0 ? (
          <EmptyState title="No teams found" description="Try a different search or game filter." icon={Users} />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {teams.data?.data.map((team) => (
                <Link
                  key={team.id}
                  to={`/teams/${team.slug}`}
                  className="group flex items-start gap-4 rounded-2xl border border-white/[0.06] bg-arena-850/70 p-5 transition hover:-translate-y-0.5 hover:border-neon-400/30"
                >
                  <EntityLogo src={team.logo_url} name={team.name} size="lg" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-base font-bold text-white group-hover:text-neon-300">
                      {team.name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {team.game?.name ?? 'Multi-game'} · {team.region ?? team.country ?? 'Global'}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Badge tone="slate">
                        <Users className="h-3 w-3" />
                        {team.members_count ?? team.members?.length ?? 0} members
                      </Badge>
                      {team.roster_locked && <Badge tone="amber">Roster locked</Badge>}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
            <Pagination meta={teams.data?.meta} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}

export function TeamDetail() {
  const { slug = '' } = useParams();
  const { user } = useAuth();

  const team = useQuery({
    queryKey: ['team', slug],
    queryFn: () => apiGet<Team>(`/teams/${slug}`),
  });

  if (team.isLoading) {
    return (
      <div className="container-page py-10">
        <LoadingState />
      </div>
    );
  }

  if (team.isError || !team.data) {
    return (
      <div className="container-page py-10">
        <ErrorState message="This team could not be found." onRetry={() => void team.refetch()} />
      </div>
    );
  }

  const data = team.data;
  const canManage =
    Boolean(user) &&
    (user?.id === data.owner?.id ||
      user?.id === data.captain?.id ||
      data.members?.some((member) => member.user_id === user?.id));

  return (
    <div>
      <div className="relative overflow-hidden border-b border-white/[0.06]">
        {data.banner_url && (
          <img src={data.banner_url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-20" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-neon-600/10 to-arena-950" />
        <div className="container-page relative py-12">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-5">
              <EntityLogo src={data.logo_url} name={data.name} size="xl" className="shadow-glow" />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-neon-400">
                  {data.game?.name ?? 'Team'}
                </p>
                <h1 className="mt-1 font-display text-4xl font-bold text-white">{data.name}</h1>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Badge status={data.status ?? 'active'} />
                  <Badge tone="slate">{data.region ?? data.country ?? 'Global'}</Badge>
                  {data.roster_locked && <Badge tone="amber">Roster locked</Badge>}
                </div>
              </div>
            </div>
            {canManage && (
              <Link
                to="/dashboard/teams"
                className="inline-flex h-10 items-center justify-center rounded-lg border border-white/10 bg-white/5 px-4 text-sm font-semibold text-white transition hover:border-white/20"
              >
                Manage team
              </Link>
            )}
          </div>
        </div>
      </div>

      <div className="container-page grid gap-8 py-10 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-8">
          <Card>
            <CardHeader><CardTitle>Roster</CardTitle></CardHeader>
            <CardContent className="p-0">
              <Table>
                <THead>
                  <TR>
                    <TH>Player</TH>
                    <TH>Role</TH>
                    <TH>Position</TH>
                    <TH className="text-right">Joined</TH>
                  </TR>
                </THead>
                <TBody>
                  {(data.members ?? []).map((member) => (
                    <TR key={member.id}>
                      <TD>
                        <Link to={`/players/${member.user?.username}`} className="flex items-center gap-3 hover:text-neon-300">
                          <EntityLogo src={member.user?.avatar_url} name={member.user?.name} size="xs" rounded="full" />
                          <div>
                            <p className="text-sm font-semibold text-white">{member.user?.name}</p>
                            <p className="text-[11px] text-slate-500">@{member.user?.username}</p>
                          </div>
                        </Link>
                      </TD>
                      <TD><Badge tone="violet">{labelize(member.role)}</Badge></TD>
                      <TD className="text-slate-400">{member.position ? labelize(member.position) : '—'}</TD>
                      <TD className="text-right text-slate-500">{formatDate(member.joined_at)}</TD>
                    </TR>
                  ))}
                  {(data.members ?? []).length === 0 && (
                    <TR>
                      <TD colSpan={4} className="py-10 text-center text-sm text-slate-500">
                        No active members.
                      </TD>
                    </TR>
                  )}
                </TBody>
              </Table>
            </CardContent>
          </Card>

          {(data.achievements ?? []).length > 0 && (
            <Card>
              <CardHeader><CardTitle>Achievements</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {(data.achievements ?? []).map((achievement) => (
                  <div key={achievement.id} className="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.02] px-4 py-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-300">
                      <Trophy className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-white">
                        {achievement.title ?? `Placement #${achievement.placement}`}
                      </p>
                      <p className="truncate text-xs text-slate-500">{achievement.tournament?.title}</p>
                    </div>
                    <span className="text-xs text-slate-500">{formatDate(achievement.awarded_at)}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Team info</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <InfoRow label="Game" value={data.game?.name ?? '—'} />
              <InfoRow label="Owner" value={data.owner?.name ?? '—'} />
              <InfoRow label="Captain" value={data.captain?.name ?? data.owner?.name ?? '—'} />
              <InfoRow label="Region" value={data.region ?? data.country ?? 'Global'} />
              <InfoRow label="Created" value={formatDate(data.created_at)} />
            </CardContent>
          </Card>

          {data.description && (
            <Card>
              <CardHeader><CardTitle>About</CardTitle></CardHeader>
              <CardContent>
                <p className="whitespace-pre-line text-sm leading-relaxed text-slate-400">{data.description}</p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader><CardTitle>Tournament history</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {(data.registrations ?? []).slice(0, 8).map((registration) => (
                <Link
                  key={registration.id}
                  to={`/tournaments/${registration.tournament?.slug}`}
                  className="flex items-center justify-between rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2 text-sm transition hover:border-white/15"
                >
                  <span className="truncate text-slate-300">{registration.tournament?.title}</span>
                  <Badge status={registration.status} />
                </Link>
              ))}
              {(data.registrations ?? []).length === 0 && (
                <p className="flex items-center gap-2 text-xs text-slate-500">
                  <ShieldCheck className="h-4 w-4" />
                  No tournament registrations yet.
                </p>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-slate-500">{label}</span>
      <span className="text-right text-xs font-medium text-slate-300">{value}</span>
    </div>
  );
}
