import { useDeferredValue, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, Trophy } from 'lucide-react';
import { apiPage } from '@/lib/api';
import { Input, Select } from '@/components/ui/input';
import { PageHeader, Pagination, ErrorState, EmptyState } from '@/components/ui/blocks';
import { SkeletonCard } from '@/components/ui/skeleton';
import { TournamentCard } from '@/components/tournament/TournamentCard';
import type { Game, Tournament } from '@/types';

export function Tournaments() {
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [game, setGame] = useState('');
  const [status, setStatus] = useState('');
  const [format, setFormat] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [deferredSearch, game, status, format]);

  const games = useQuery({
    queryKey: ['games', 'filter'],
    queryFn: () => apiPage<Game>('/games'),
  });

  const tournaments = useQuery({
    queryKey: ['tournaments', { q: deferredSearch, game, status, format, page }],
    queryFn: () =>
      apiPage<Tournament>('/tournaments', {
        params: {
          q: deferredSearch || undefined,
          game: game || undefined,
          status: status || undefined,
          format: format || undefined,
          page,
        },
      }),
  });

  return (
    <div className="container-page py-10">
      <PageHeader
        eyebrow="Compete"
        title="Tournaments"
        description="Find your next cup. Filter by game, format, or status and register in minutes."
      />

      <div className="mt-8 grid gap-3 rounded-2xl border border-white/[0.06] bg-arena-850/60 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <Input
            className="pl-9"
            placeholder="Search tournaments…"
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
        <Select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">Any status</option>
          <option value="registration_open">Registration open</option>
          <option value="registration_closed">Registration closed</option>
          <option value="live">Live</option>
          <option value="completed">Completed</option>
        </Select>
        <Select value={format} onChange={(event) => setFormat(event.target.value)}>
          <option value="">Any format</option>
          <option value="single_elimination">Single elimination</option>
          <option value="double_elimination">Double elimination</option>
          <option value="round_robin">Round robin</option>
          <option value="swiss">Swiss</option>
          <option value="group_stage">Group stage</option>
          <option value="battle_royale">Battle royale</option>
        </Select>
      </div>

      <div className="mt-8">
        {tournaments.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <SkeletonCard key={index} />
            ))}
          </div>
        ) : tournaments.isError ? (
          <ErrorState onRetry={() => void tournaments.refetch()} />
        ) : (tournaments.data?.data.length ?? 0) === 0 ? (
          <EmptyState
            title="No tournaments found"
            description="Try adjusting your filters, or check back when new cups are announced."
            icon={Trophy}
          />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {tournaments.data?.data.map((tournament) => (
                <TournamentCard key={tournament.id} tournament={tournament} />
              ))}
            </div>
            <Pagination meta={tournaments.data?.meta} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
