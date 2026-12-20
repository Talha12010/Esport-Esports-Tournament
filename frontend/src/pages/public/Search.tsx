import { useDeferredValue, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Clock,
  Gamepad2,
  History,
  Newspaper,
  Search as SearchIcon,
  Shield,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { apiGet, apiPage, apiDelete } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { formatDate } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EntityLogo } from '@/components/common/Entity';
import { Tabs } from '@/components/ui/tabs';
import { EmptyState, PageHeader } from '@/components/ui/blocks';
import type { Game, NewsPost, Team, Tournament } from '@/types';

interface SearchUser {
  id: number;
  name: string;
  username: string;
  avatar_url?: string | null;
  profile?: { country?: string | null } | null;
}

interface SearchHistoryItem {
  id: number;
  query: string;
  results_count: number;
  created_at?: string;
}

interface SearchResults {
  query: string;
  total: number;
  results: {
    games?: Game[];
    tournaments?: Tournament[];
    teams?: Team[];
    players?: SearchUser[];
    news?: NewsPost[];
  };
}

const typeOptions = [
  { id: 'all', label: 'Everything' },
  { id: 'tournaments', label: 'Tournaments' },
  { id: 'teams', label: 'Teams' },
  { id: 'players', label: 'Players' },
  { id: 'games', label: 'Games' },
  { id: 'news', label: 'News' },
];

export function Search() {
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const toast = useToast();

  const initialQuery = params.get('q') ?? '';
  const initialType = params.get('type') ?? 'all';

  const [input, setInput] = useState(initialQuery);
  const [type, setType] = useState(initialType);
  const query = useDeferredValue(input.trim());

  useEffect(() => {
    const next = new URLSearchParams(params);
    if (query.length >= 2) {
      next.set('q', query);
    } else {
      next.delete('q');
    }
    if (type !== 'all') {
      next.set('type', type);
    } else {
      next.delete('type');
    }
    if (next.toString() !== params.toString()) {
      setParams(next, { replace: true });
    }
  }, [query, type, params, setParams]);

  const results = useQuery({
    queryKey: ['search', query, type],
    queryFn: () =>
      apiGet<SearchResults>('/search', {
        params: { q: query, type: type === 'all' ? undefined : type },
      }),
    enabled: query.length >= 2,
  });

  const history = useQuery({
    queryKey: ['search', 'history'],
    queryFn: () => apiGet<SearchHistoryItem[]>('/search/history'),
    enabled: Boolean(user),
  });

  const clearHistory = async () => {
    await apiDelete('/search/history');
    toast.info('Search history cleared');
    void history.refetch();
  };

  const total = results.data?.total ?? 0;

  return (
    <div className="container-page py-10">
      <PageHeader
        eyebrow="Discovery"
        title="Search the arena"
        description="Find tournaments, teams, players, games, and articles across ARENA X."
      />

      <div className="mt-8 rounded-2xl border border-white/[0.06] bg-arena-850/60 p-4">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setInput(input.trim());
          }}
          className="relative"
        >
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <Input
            className="h-12 pl-10 pr-10 text-base"
            placeholder="Search players, teams, tournaments…"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            autoFocus
          />
          {input && (
            <button
              type="button"
              onClick={() => setInput('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-white"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </form>

        <div className="mt-4">
          <Tabs
            value={type}
            onChange={setType}
            items={typeOptions.map((option) => ({ id: option.id, label: option.label }))}
          />
        </div>

        {user && (history.data?.length ?? 0) > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <History className="h-3.5 w-3.5" />
              Recent
            </span>
            {history.data?.slice(0, 8).map((item) => (
              <Link
                key={item.id}
                to={`/search?q=${encodeURIComponent(item.query)}`}
                onClick={() => setInput(item.query)}
                className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs text-slate-300 transition hover:border-volt-500/30 hover:text-white"
              >
                {item.query}
              </Link>
            ))}
            <Button variant="ghost" size="sm" onClick={() => void clearHistory()}>
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </Button>
          </div>
        )}
      </div>

      <div className="mt-8">
        {query.length < 2 ? (
          <EmptyState
            title="Start typing to search"
            description="Enter at least two characters. Results update as you type."
            icon={SearchIcon}
          />
        ) : results.isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="h-16 animate-pulse rounded-xl bg-white/[0.04]" />
            ))}
          </div>
        ) : results.isError ? (
          <EmptyState title="Search failed" description="Please try again in a moment." icon={SearchIcon} />
        ) : total === 0 ? (
          <EmptyState
            title={`No results for “${query}”`}
            description="Try a different spelling, a shorter term, or another category."
            icon={SearchIcon}
          />
        ) : (
          <div className="grid gap-8 lg:grid-cols-2">
            {(results.data?.results.tournaments?.length ?? 0) > 0 && (
              <section>
                <h2 className="mb-3 inline-flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wide text-slate-300">
                  <Trophy className="h-4 w-4 text-volt-400" />
                  Tournaments
                </h2>
                <div className="space-y-2">
                  {results.data?.results.tournaments?.map((tournament) => (
                    <Link
                      key={tournament.id}
                      to={`/tournaments/${tournament.slug}`}
                      className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-arena-850/60 p-3 transition hover:border-volt-500/30"
                    >
                      <EntityLogo src={tournament.logo_url} name={tournament.title} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">{tournament.title}</p>
                        <p className="text-xs text-slate-500">
                          {tournament.game?.name ?? 'Multi-game'} · {formatDate(tournament.starts_at)}
                        </p>
                      </div>
                      <Badge status={tournament.status} />
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {(results.data?.results.teams?.length ?? 0) > 0 && (
              <section>
                <h2 className="mb-3 inline-flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wide text-slate-300">
                  <Users className="h-4 w-4 text-neon-400" />
                  Teams
                </h2>
                <div className="space-y-2">
                  {results.data?.results.teams?.map((team) => (
                    <Link
                      key={team.id}
                      to={`/teams/${team.slug}`}
                      className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-arena-850/60 p-3 transition hover:border-neon-400/30"
                    >
                      <EntityLogo src={team.logo_url} name={team.name} size="sm" rounded="full" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">{team.name}</p>
                        <p className="text-xs text-slate-500">
                          {team.game?.name ?? 'Multi-game'} · {team.region ?? team.country ?? 'Global'}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {(results.data?.results.players?.length ?? 0) > 0 && (
              <section>
                <h2 className="mb-3 inline-flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wide text-slate-300">
                  <Shield className="h-4 w-4 text-emerald-400" />
                  Players
                </h2>
                <div className="space-y-2">
                  {results.data?.results.players?.map((player) => (
                    <Link
                      key={player.id}
                      to={`/players/${player.username}`}
                      className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-arena-850/60 p-3 transition hover:border-emerald-400/30"
                    >
                      <EntityLogo src={player.avatar_url} name={player.name} size="sm" rounded="full" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">{player.name}</p>
                        <p className="text-xs text-slate-500">
                          @{player.username}
                          {player.profile?.country ? ` · ${player.profile.country}` : ''}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {(results.data?.results.games?.length ?? 0) > 0 && (
              <section>
                <h2 className="mb-3 inline-flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wide text-slate-300">
                  <Gamepad2 className="h-4 w-4 text-volt-400" />
                  Games
                </h2>
                <div className="space-y-2">
                  {results.data?.results.games?.map((game) => (
                    <Link
                      key={game.id}
                      to={`/games/${game.slug}`}
                      className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-arena-850/60 p-3 transition hover:border-volt-500/30"
                    >
                      <EntityLogo src={game.logo_url} name={game.name} size="sm" />
                      <p className="text-sm font-semibold text-white">{game.name}</p>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {(results.data?.results.news?.length ?? 0) > 0 && (
              <section>
                <h2 className="mb-3 inline-flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wide text-slate-300">
                  <Newspaper className="h-4 w-4 text-slate-400" />
                  News
                </h2>
                <div className="space-y-2">
                  {results.data?.results.news?.map((post) => (
                    <Link
                      key={post.id}
                      to={`/news/${post.slug}`}
                      className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-arena-850/60 p-3 transition hover:border-white/20"
                    >
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.04]">
                        <Newspaper className="h-4 w-4 text-slate-400" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{post.title}</p>
                        <p className="inline-flex items-center gap-1 text-xs text-slate-500">
                          <Clock className="h-3 w-3" />
                          {formatDate(post.published_at)}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
