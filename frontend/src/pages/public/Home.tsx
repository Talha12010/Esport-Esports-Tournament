import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Flame,
  Gamepad2,
  Radio,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { apiGet, apiPage } from '@/lib/api';
import { formatCurrency, formatNumber } from '@/lib/format';
import { buttonVariants } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { SkeletonCard } from '@/components/ui/skeleton';
import { SectionHeading } from '@/components/common/Entity';
import { TournamentCard } from '@/components/tournament/TournamentCard';
import { MatchCard } from '@/components/match/MatchCard';
import { NewsCard } from '@/components/news/NewsCard';
import { EmptyState, ErrorState } from '@/components/ui/blocks';
import type { Game, GameMatch, NewsPost, Ranking, Tournament } from '@/types';
import { EntityLogo } from '@/components/common/Entity';
import { cn } from '@/lib/cn';

export function Home() {
  const tournaments = useQuery({
    queryKey: ['home', 'tournaments'],
    queryFn: () => apiPage<Tournament>('/tournaments'),
  });

  const liveMatches = useQuery({
    queryKey: ['home', 'live'],
    queryFn: () => apiGet<GameMatch[]>('/matches/live'),
    refetchInterval: 30_000,
  });

  const upcoming = useQuery({
    queryKey: ['home', 'upcoming'],
    queryFn: () => apiPage<GameMatch>('/matches', { params: { upcoming: 1 } }),
  });

  const games = useQuery({
    queryKey: ['home', 'games'],
    queryFn: () => apiPage<Game>('/games'),
  });

  const topPlayers = useQuery({
    queryKey: ['home', 'players'],
    queryFn: () => apiPage<Ranking>('/rankings/players', { params: { scope: 'global' } }),
  });

  const news = useQuery({
    queryKey: ['home', 'news'],
    queryFn: () => apiPage<NewsPost>('/news'),
  });

  const live = liveMatches.data ?? [];
  const featured = (tournaments.data?.data ?? []).slice(0, 6);
  const totalPrize = (tournaments.data?.data ?? []).reduce(
    (sum, tournament) => sum + Number(tournament.prize_pool ?? 0),
    0,
  );

  return (
    <div>
      <section className="relative overflow-hidden border-b border-white/[0.06] bg-hero-radial">
        <div className="arena-grid absolute inset-0 opacity-40" />
        <div className="container-page relative py-20 sm:py-28">
          <div className="mx-auto max-w-3xl text-center">
            <Badge tone="violet" className="mx-auto">
              <Sparkles className="h-3 w-3" />
              The competitive circuit
            </Badge>
            <h1 className="mt-5 font-display text-4xl font-bold leading-tight tracking-tight text-white sm:text-6xl">
              The arena never <span className="text-gradient">sleeps.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-base text-slate-400 sm:text-lg">
              Host tournaments, forge teams, and climb global rankings. ARENA X is where esports
              organizations run their best events.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link to="/tournaments" className={cn(buttonVariants({ size: 'lg' }))}>
                Browse tournaments
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/register" className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }))}>
                Create your account
              </Link>
            </div>
            {live.length > 0 && (
              <Link
                to={`/scoreboard/match/${live[0].id}`}
                className="mx-auto mt-6 inline-flex items-center gap-2 rounded-full border border-red-500/30 bg-red-500/10 px-4 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/15"
              >
                <Radio className="h-3.5 w-3.5 animate-pulse" />
                {live.length} match{live.length === 1 ? '' : 'es'} live right now
              </Link>
            )}
          </div>

          <div className="mx-auto mt-14 grid max-w-4xl grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { label: 'Tournaments', value: formatNumber(tournaments.data?.meta?.total ?? featured.length), icon: Trophy },
              { label: 'Prize pool', value: formatCurrency(totalPrize), icon: Flame },
              { label: 'Games', value: formatNumber(games.data?.data.length ?? 0), icon: Gamepad2 },
              { label: 'Ranked players', value: formatNumber(topPlayers.data?.meta?.total ?? topPlayers.data?.data.length ?? 0), icon: Users },
            ].map((stat) => (
              <div key={stat.label} className="glass rounded-2xl px-4 py-5 text-center">
                <stat.icon className="mx-auto h-5 w-5 text-volt-400" />
                <p className="mt-2 font-display text-xl font-bold text-white">{stat.value}</p>
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page py-14">
        <SectionHeading
          title="Featured tournaments"
          description="The biggest cups on the circuit right now."
          to="/tournaments"
        />
        {tournaments.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <SkeletonCard key={index} />
            ))}
          </div>
        ) : tournaments.isError ? (
          <ErrorState onRetry={() => void tournaments.refetch()} />
        ) : featured.length === 0 ? (
          <EmptyState
            title="No tournaments yet"
            description="Organizers are warming up. Check back soon or host the first cup."
            icon={Trophy}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((tournament) => (
              <TournamentCard key={tournament.id} tournament={tournament} />
            ))}
          </div>
        )}
      </section>

      <section className="container-page grid gap-10 py-6 lg:grid-cols-[1.35fr_1fr]">
        <div>
          <SectionHeading title="Live & upcoming" description="Track the action in real time." />
          <div className="grid gap-3 sm:grid-cols-2">
            {live.map((match) => (
              <MatchCard key={match.id} match={match} />
            ))}
            {(upcoming.data?.data ?? []).slice(0, live.length > 0 ? 2 : 4).map((match) => (
              <MatchCard key={match.id} match={match} />
            ))}
            {live.length === 0 && (upcoming.data?.data.length ?? 0) === 0 && (
              <div className="sm:col-span-2">
                <EmptyState
                  title="No scheduled matches"
                  description="Once brackets are generated, matches will appear here."
                  icon={Radio}
                />
              </div>
            )}
          </div>
        </div>

        <div>
          <SectionHeading title="Top players" description="Global ranking leaders." to="/rankings" />
          <div className="space-y-2">
            {(topPlayers.data?.data ?? []).slice(0, 6).map((ranking) => {
              const player = ranking.subject as { id: number; name?: string; username?: string; avatar_url?: string | null } | undefined;
              if (!player) return null;
              return (
                <Link
                  key={ranking.id}
                  to={`/players/${player.username ?? player.id}`}
                  className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-arena-850/70 px-4 py-3 transition hover:border-white/15"
                >
                  <span className="w-6 text-center font-display text-sm font-bold text-volt-300">#{ranking.rank}</span>
                  <EntityLogo src={player.avatar_url} name={player.name} size="sm" rounded="full" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{player.name}</p>
                    <p className="truncate text-xs text-slate-500">@{player.username}</p>
                  </div>
                  <span className="font-display text-sm font-bold text-white">{formatNumber(ranking.points)}</span>
                </Link>
              );
            })}
            {(topPlayers.data?.data.length ?? 0) === 0 && (
              <EmptyState title="Rankings warming up" description="Complete matches to populate the leaderboard." />
            )}
          </div>
        </div>
      </section>

      <section className="container-page py-14">
        <SectionHeading title="Games" description="Pick your battlefield." to="/games" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(games.data?.data ?? []).slice(0, 8).map((game) => (
            <Link
              key={game.id}
              to={`/games/${game.slug}`}
              className="group flex items-center gap-3 rounded-xl border border-white/[0.06] bg-arena-850/70 p-4 transition hover:border-neon-400/30"
            >
              <EntityLogo src={game.logo_url} name={game.name} size="md" />
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold text-white group-hover:text-neon-300">
                  {game.name}
                </p>
                <p className="text-xs text-slate-500">
                  {game.tournaments_count ?? 0} tournaments
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="container-page pb-16">
        <SectionHeading title="Latest news" description="Stories from across the arena." to="/news" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(news.data?.data ?? []).slice(0, 3).map((post) => (
            <NewsCard key={post.id} post={post} />
          ))}
        </div>
      </section>

      <section className="container-page pb-20">
        <div className="relative overflow-hidden rounded-3xl border border-volt-500/20 bg-gradient-to-r from-volt-700/25 via-arena-850 to-neon-600/15 p-8 sm:p-12">
          <div className="arena-grid absolute inset-0 opacity-30" />
          <div className="relative flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">Ready to run your own cup?</h2>
              <p className="mt-2 max-w-xl text-sm text-slate-300">
                Create brackets, manage registrations, verify payments, and stream live scoreboards —
                all from one dashboard.
              </p>
            </div>
            <Link to="/register" className={cn(buttonVariants({ size: 'lg' }), 'shrink-0')}>
              Start organizing
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
