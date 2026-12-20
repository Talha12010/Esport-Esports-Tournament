import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarClock, Radio } from 'lucide-react';
import { apiGet, apiPage } from '@/lib/api';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState, ErrorState, PageHeader } from '@/components/ui/blocks';
import { SkeletonCard } from '@/components/ui/skeleton';
import { MatchCard } from '@/components/match/MatchCard';
import { cn } from '@/lib/cn';
import type { GameMatch, Paginated } from '@/types';

export function LiveMatches() {
  const live = useQuery({
    queryKey: ['matches', 'live'],
    queryFn: () => apiGet<GameMatch[]>('/matches/live'),
    refetchInterval: 15_000,
  });

  const upcoming = useQuery({
    queryKey: ['matches', 'upcoming'],
    queryFn: () => apiPage<GameMatch>('/matches', { params: { upcoming: 1 } }),
    refetchInterval: 60_000,
  });

  return (
    <div className="container-page py-10">
      <PageHeader
        eyebrow="Broadcast center"
        title="Live matches"
        description="Every match currently in play, updated in real time. Jump into a scoreboard to follow along."
        actions={
          <Link to="/tournaments" className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}>
            Browse tournaments
            <ArrowRight className="h-4 w-4" />
          </Link>
        }
      />

      <section className="mt-8">
        <h2 className="mb-3 inline-flex items-center gap-2 font-display text-sm font-bold uppercase tracking-[0.16em] text-slate-300">
          <Radio className="h-4 w-4 animate-pulse text-red-400" />
          On air
          {typeof live.data?.length === 'number' && (
            <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[11px] font-bold text-red-300">
              {live.data.length}
            </span>
          )}
        </h2>

        {live.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <SkeletonCard key={index} />
            ))}
          </div>
        ) : live.isError ? (
          <ErrorState onRetry={() => void live.refetch()} />
        ) : (live.data?.length ?? 0) === 0 ? (
          <EmptyState
            title="Nothing live right now"
            description="No matches are in play at the moment. Check the upcoming schedule below."
            icon={Radio}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {live.data?.map((match) => (
              <MatchCard key={match.id} match={match} className="border-red-500/20" />
            ))}
          </div>
        )}
      </section>

      <section className="mt-12">
        <h2 className="mb-3 inline-flex items-center gap-2 font-display text-sm font-bold uppercase tracking-[0.16em] text-slate-300">
          <CalendarClock className="h-4 w-4 text-neon-400" />
          Coming up
        </h2>

        {upcoming.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <SkeletonCard key={index} />
            ))}
          </div>
        ) : upcoming.isError ? (
          <ErrorState onRetry={() => void upcoming.refetch()} />
        ) : (upcoming.data as Paginated<GameMatch> | undefined)?.data.length === 0 ? (
          <EmptyState
            title="No scheduled matches"
            description="Once organizers publish brackets, upcoming matches will appear here."
            icon={CalendarClock}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {upcoming.data?.data.map((match) => (
              <MatchCard key={match.id} match={match} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
