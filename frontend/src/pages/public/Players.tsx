import { useDeferredValue, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Trophy, UserPlus, UserCheck, Users } from 'lucide-react';
import { apiGet, apiPage, apiPost, errorMessage } from '@/lib/api';
import { formatCurrency, formatDate, labelize } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EntityLogo } from '@/components/common/Entity';
import { Input, Select } from '@/components/ui/input';
import { EmptyState, ErrorState, LoadingState, PageHeader, Pagination } from '@/components/ui/blocks';
import { SkeletonCard } from '@/components/ui/skeleton';
import { MatchCard } from '@/components/match/MatchCard';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import type {
  Game,
  GameMatch,
  Ranking,
  Team,
  TeamAchievement,
  User,
} from '@/types';

export function Players() {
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

  const players = useQuery({
    queryKey: ['players', { q: deferredSearch, game, page }],
    queryFn: () =>
      apiPage<User>('/players', {
        params: { q: deferredSearch || undefined, game: game || undefined, page },
      }),
  });

  return (
    <div className="container-page py-10">
      <PageHeader
        eyebrow="Competitors"
        title="Players"
        description="Every ranked competitor on ARENA X, ranked by accumulated points."
      />

      <div className="mt-8 grid gap-3 rounded-2xl border border-white/[0.06] bg-arena-850/60 p-4 sm:grid-cols-[1fr_240px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <Input
            className="pl-9"
            placeholder="Search players…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <Select value={game} onChange={(event) => setGame(event.target.value)}>
          <option value="">All games</option>
          {(games.data?.data ?? []).map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </Select>
      </div>

      <div className="mt-8">
        {players.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <SkeletonCard key={index} />
            ))}
          </div>
        ) : players.isError ? (
          <ErrorState onRetry={() => void players.refetch()} />
        ) : (players.data?.data.length ?? 0) === 0 ? (
          <EmptyState title="No players found" description="Try adjusting your search." icon={Users} />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {players.data?.data.map((player) => (
                <Link
                  key={player.id}
                  to={`/players/${player.username}`}
                  className="group rounded-2xl border border-white/[0.06] bg-arena-850/70 p-5 text-center transition hover:-translate-y-0.5 hover:border-volt-400/30"
                >
                  <EntityLogo
                    src={player.avatar_url}
                    name={player.name}
                    size="xl"
                    rounded="full"
                    className="mx-auto"
                  />
                  <p className="mt-3 truncate font-display text-base font-bold text-white group-hover:text-volt-300">
                    {player.name}
                  </p>
                  <p className="truncate text-xs text-slate-500">@{player.username}</p>
                  <div className="mt-3 flex justify-center gap-2">
                    <Badge tone="slate">
                      {player.profile?.country ?? 'Global'}
                    </Badge>
                    {(player.player_statistics?.length ?? 0) > 0 && (
                      <Badge tone="violet">{player.player_statistics?.[0]?.game?.name}</Badge>
                    )}
                  </div>
                </Link>
              ))}
            </div>
            <Pagination meta={players.data?.meta} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}

interface PlayerPayload {
  player: User;
  teams: Team[];
  achievements: TeamAchievement[];
  recent_matches: GameMatch[];
  rankings: Ranking[];
  followers_count: number;
}

export function PlayerDetail() {
  const { username = '' } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const playerQuery = useQuery({
    queryKey: ['player', username],
    queryFn: () => apiGet<PlayerPayload>(`/players/${username}`),
  });

  const follows = useQuery({
    queryKey: ['follows', 'user'],
    queryFn: () => apiGet<{ followable_id: number }[]>('/follows', { params: { type: 'user' } }),
    enabled: Boolean(user),
  });

  const isFollowing = (follows.data ?? []).some(
    (follow) => follow.followable_id === playerQuery.data?.player.id,
  );

  const follow = useMutation({
    mutationFn: () =>
      apiPost<{ following: boolean }>('/follows/toggle', {
        followable_type: 'user',
        followable_id: playerQuery.data?.player.id,
      }),
    onSuccess: (result) => {
      toast.success(result.following ? 'Following player' : 'Unfollowed player');
      void queryClient.invalidateQueries({ queryKey: ['follows', 'user'] });
    },
    onError: (error) => toast.error('Action failed', errorMessage(error)),
  });

  if (playerQuery.isLoading) {
    return (
      <div className="container-page py-10">
        <LoadingState />
      </div>
    );
  }

  if (playerQuery.isError || !playerQuery.data) {
    return (
      <div className="container-page py-10">
        <ErrorState message="This player profile could not be found or is private." onRetry={() => void playerQuery.refetch()} />
      </div>
    );
  }

  const { player, teams, achievements, recent_matches: recentMatches, rankings, followers_count: followersCount } = playerQuery.data;
  const globalRanking = rankings.find((ranking) => ranking.scope === 'global');
  const statistics = player.player_statistics ?? [];

  return (
    <div>
      <div className="relative overflow-hidden border-b border-white/[0.06]">
        <div className="absolute inset-0 bg-gradient-to-b from-volt-700/15 to-arena-950" />
        <div className="container-page relative py-12">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-5">
              <EntityLogo src={player.avatar_url} name={player.name} size="xl" rounded="full" className="shadow-glow" />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-volt-400">Player</p>
                <h1 className="mt-1 font-display text-4xl font-bold text-white">{player.name}</h1>
                <p className="mt-1 text-sm text-slate-500">
                  @{player.username} · {player.profile?.country ?? 'Global'}
                  {player.profile?.preferred_game && <> · {player.profile.preferred_game.name}</>}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {globalRanking && <Badge tone="violet">Global #{globalRanking.rank}</Badge>}
                  <Badge tone="slate">{followersCount} followers</Badge>
                  {statistics.slice(0, 2).map((stat) => (
                    <Badge key={stat.id} tone="cyan">{stat.game?.name}</Badge>
                  ))}
                </div>
              </div>
            </div>

            {user && user.id !== player.id && (
              <Button
                variant={isFollowing ? 'secondary' : 'primary'}
                onClick={() => follow.mutate()}
                loading={follow.isPending}
              >
                {isFollowing ? <UserCheck className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                {isFollowing ? 'Following' : 'Follow'}
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="container-page grid gap-8 py-10 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-8">
          {statistics.length > 0 && (
            <Card>
              <CardHeader><CardTitle>Statistics</CardTitle></CardHeader>
              <CardContent className="p-0">
                <Table>
                  <THead>
                    <TR>
                      <TH>Game</TH>
                      <TH className="text-right">Matches</TH>
                      <TH className="text-right">Wins</TH>
                      <TH className="text-right">Win rate</TH>
                      <TH className="text-right">Elo</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {statistics.map((stat) => (
                      <TR key={stat.id}>
                        <TD className="font-medium text-white">{stat.game?.name ?? '—'}</TD>
                        <TD className="text-right text-slate-400">{stat.matches_played}</TD>
                        <TD className="text-right text-slate-400">{stat.wins}</TD>
                        <TD className="text-right text-slate-400">
                          {stat.matches_played > 0 ? `${Math.round((stat.wins / stat.matches_played) * 100)}%` : '—'}
                        </TD>
                        <TD className="text-right font-semibold text-white">{Math.round(stat.elo_rating ?? 0)}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </CardContent>
            </Card>
          )}

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white">Recent matches</h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {recentMatches.slice(0, 6).map((match) => (
                <MatchCard key={match.id} match={match} />
              ))}
              {recentMatches.length === 0 && (
                <div className="sm:col-span-2">
                  <EmptyState title="No completed matches" description="Completed matches will appear here." icon={Trophy} />
                </div>
              )}
            </div>
          </section>

          {achievements.length > 0 && (
            <Card>
              <CardHeader><CardTitle>Achievements</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {achievements.map((achievement) => (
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
                    {achievement.prize_amount ? (
                      <span className="text-xs font-semibold text-volt-300">{formatCurrency(achievement.prize_amount)}</span>
                    ) : (
                      <span className="text-xs text-slate-500">{formatDate(achievement.awarded_at)}</span>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Rankings</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {rankings.slice(0, 6).map((ranking) => (
                <div key={ranking.id} className="flex items-center justify-between rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2">
                  <div>
                    <p className="text-xs font-semibold text-white">
                      {labelize(ranking.scope)} {ranking.game ? `· ${ranking.game.name}` : ''}
                    </p>
                    <p className="text-[11px] text-slate-500">{ranking.points} points</p>
                  </div>
                  <span className="font-display text-sm font-bold text-volt-300">#{ranking.rank}</span>
                </div>
              ))}
              {rankings.length === 0 && <p className="text-xs text-slate-500">No rankings yet.</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Teams</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {teams.map((team) => (
                <Link
                  key={team.id}
                  to={`/teams/${team.slug}`}
                  className="flex items-center gap-3 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2 transition hover:border-white/15"
                >
                  <EntityLogo src={team.logo_url} name={team.name} size="xs" />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">{team.name}</p>
                    <p className="text-[11px] text-slate-500">{team.game?.name}</p>
                  </div>
                </Link>
              ))}
              {teams.length === 0 && <p className="text-xs text-slate-500">Not on a team yet.</p>}
            </CardContent>
          </Card>

          {player.profile?.bio && (
            <Card>
              <CardHeader><CardTitle>About</CardTitle></CardHeader>
              <CardContent>
                <p className="whitespace-pre-line text-sm leading-relaxed text-slate-400">{player.profile.bio}</p>
              </CardContent>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
