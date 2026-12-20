import { useDeferredValue, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Crown, Minus, Search, TrendingDown, TrendingUp, Users } from 'lucide-react';
import { apiPage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import { EntityLogo } from '@/components/common/Entity';
import { Input, Select } from '@/components/ui/input';
import { Tabs } from '@/components/ui/tabs';
import { EmptyState, ErrorState, PageHeader, Pagination } from '@/components/ui/blocks';
import { SkeletonRows } from '@/components/ui/skeleton';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import type { Game, Ranking, Team, User } from '@/types';

type Subject = 'players' | 'teams';
type Scope = 'global' | 'game' | 'country';

function rankMovement(ranking: Ranking) {
  if (ranking.previous_rank == null) return <Minus className="h-3.5 w-3.5 text-slate-600" />;
  const delta = ranking.previous_rank - ranking.rank;
  if (delta > 0) {
    return (
      <span className="inline-flex items-center gap-0.5 text-emerald-300">
        <TrendingUp className="h-3.5 w-3.5" />
        {delta}
      </span>
    );
  }
  if (delta < 0) {
    return (
      <span className="inline-flex items-center gap-0.5 text-red-300">
        <TrendingDown className="h-3.5 w-3.5" />
        {Math.abs(delta)}
      </span>
    );
  }
  return <Minus className="h-3.5 w-3.5 text-slate-600" />;
}

function rankingSubject(ranking: Ranking): { name: string; handle?: string; logo?: string | null; href: string } {
  if (ranking.subject_type === 'team') {
    const team = ranking.subject as Team | undefined;
    return {
      name: team?.name ?? `Team #${ranking.subject_id}`,
      logo: team?.logo_url,
      handle: team?.region ?? undefined,
      href: `/teams/${team?.slug ?? ranking.subject_id}`,
    };
  }

  const user = ranking.subject as User | undefined;
  return {
    name: user?.name ?? `Player #${ranking.subject_id}`,
    handle: user?.username ? `@${user.username}` : undefined,
    logo: user?.avatar_url,
    href: `/players/${user?.username ?? ranking.subject_id}`,
  };
}

export function Rankings() {
  const [subject, setSubject] = useState<Subject>('players');
  const [scope, setScope] = useState<Scope>('global');
  const [game, setGame] = useState('');
  const [country, setCountry] = useState('');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [subject, scope, game, country, deferredSearch]);

  const games = useQuery({
    queryKey: ['games', 'filter'],
    queryFn: () => apiPage<Game>('/games'),
  });

  const rankings = useQuery({
    queryKey: ['rankings', subject, { scope, game, country, q: deferredSearch, page }],
    queryFn: () =>
      apiPage<Ranking>(`/rankings/${subject}`, {
        params: {
          scope,
          game_id: scope === 'game' ? game || undefined : undefined,
          country: scope === 'country' ? country || undefined : undefined,
          q: deferredSearch || undefined,
          page,
        },
      }),
    enabled: scope !== 'game' || Boolean(game),
  });

  const missingFilter = scope === 'game' && !game;

  return (
    <div className="container-page py-10">
      <PageHeader
        eyebrow="Leaderboards"
        title="Rankings"
        description="Verified competitive performance across the ARENA X circuit, recalculated whenever results are locked."
      />

      <div className="mt-8 space-y-4 rounded-2xl border border-white/[0.06] bg-arena-850/60 p-4">
        <Tabs
          value={subject}
          onChange={(value) => setSubject(value as Subject)}
          items={[
            { id: 'players', label: 'Players' },
            { id: 'teams', label: 'Teams' },
          ]}
        />

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select value={scope} onChange={(event) => setScope(event.target.value as Scope)}>
            <option value="global">Global rankings</option>
            <option value="game">Per game</option>
            <option value="country">Per country</option>
          </Select>
          <Select value={game} onChange={(event) => setGame(event.target.value)} disabled={scope !== 'game'}>
            <option value="">All games</option>
            {(games.data?.data ?? []).map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </Select>
          <Input
            value={country}
            onChange={(event) => setCountry(event.target.value)}
            placeholder="Country (e.g. Brazil)"
            disabled={scope !== 'country'}
          />
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <Input
              className="pl-9"
              placeholder={`Search ${subject}…`}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="mt-6">
        {missingFilter ? (
          <EmptyState
            title="Choose a game"
            description="Game rankings are calculated per title. Select a game above to load its leaderboard."
            icon={Crown}
          />
        ) : rankings.isLoading ? (
          <SkeletonRows rows={10} />
        ) : rankings.isError ? (
          <ErrorState onRetry={() => void rankings.refetch()} />
        ) : (rankings.data?.data.length ?? 0) === 0 ? (
          <EmptyState
            title="No ranked competitors yet"
            description="Rankings are built from verified match results. Complete a few matches to appear here."
            icon={Users}
          />
        ) : (
          <>
            <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-arena-850/60">
              <Table>
                <THead>
                  <TR>
                    <TH className="w-20">Rank</TH>
                    <TH>Competitor</TH>
                    <TH>Game</TH>
                    <TH className="text-center">Matches</TH>
                    <TH className="text-center">W</TH>
                    <TH className="text-center">L</TH>
                    <TH className="text-center">Move</TH>
                    <TH className="text-right">Points</TH>
                  </TR>
                </THead>
                <TBody>
                  {rankings.data?.data.map((ranking) => {
                    const entry = rankingSubject(ranking);
                    return (
                      <TR key={ranking.id}>
                        <TD>
                          <span
                            className={cn(
                              'inline-flex h-8 w-8 items-center justify-center rounded-lg font-display font-bold',
                              ranking.rank === 1
                                ? 'bg-amber-500/15 text-amber-300'
                                : ranking.rank <= 3
                                  ? 'bg-white/[0.08] text-white'
                                  : 'bg-white/[0.03] text-slate-400',
                            )}
                          >
                            {ranking.rank}
                          </span>
                        </TD>
                        <TD>
                          <Link to={entry.href} className="flex items-center gap-3 transition hover:text-volt-300">
                            <EntityLogo src={entry.logo} name={entry.name} size="sm" rounded="full" />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-white">{entry.name}</p>
                              <p className="truncate text-[11px] text-slate-500">{entry.handle ?? '—'}</p>
                            </div>
                          </Link>
                        </TD>
                        <TD className="text-slate-400">{ranking.game?.name ?? 'Global'}</TD>
                        <TD className="text-center text-slate-400">{ranking.matches_played ?? 0}</TD>
                        <TD className="text-center text-emerald-300">{ranking.wins ?? 0}</TD>
                        <TD className="text-center text-red-300">{ranking.losses ?? 0}</TD>
                        <TD className="text-center">{rankMovement(ranking)}</TD>
                        <TD className="text-right font-display text-base font-bold text-white">
                          {formatNumber(ranking.points)}
                        </TD>
                      </TR>
                    );
                  })}
                </TBody>
              </Table>
            </div>
            <Pagination meta={rankings.data?.meta} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
