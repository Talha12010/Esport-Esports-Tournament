import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Gamepad2, Trophy, Users } from 'lucide-react';
import { apiGet, apiPage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { labelize } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { EntityLogo, SectionHeading } from '@/components/common/Entity';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/ui/blocks';
import { SkeletonCard } from '@/components/ui/skeleton';
import { TournamentCard } from '@/components/tournament/TournamentCard';
import type { Game, Tournament } from '@/types';

export function Games() {
  const games = useQuery({
    queryKey: ['games'],
    queryFn: () => apiPage<Game>('/games'),
  });

  return (
    <div className="container-page py-10">
      <PageHeader
        eyebrow="Disciplines"
        title="Games"
        description="Every title on the ARENA X circuit, with tournament counts and rulesets."
      />

      {games.isLoading ? (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <SkeletonCard key={index} />
          ))}
        </div>
      ) : games.isError ? (
        <div className="mt-8">
          <ErrorState onRetry={() => void games.refetch()} />
        </div>
      ) : (games.data?.data.length ?? 0) === 0 ? (
        <div className="mt-8">
          <EmptyState title="No games configured" description="An administrator has not added games yet." icon={Gamepad2} />
        </div>
      ) : (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {games.data?.data.map((game) => (
            <Link
              key={game.id}
              to={`/games/${game.slug}`}
              className="group overflow-hidden rounded-2xl border border-white/[0.06] bg-arena-850/70 transition hover:-translate-y-0.5 hover:border-neon-400/30"
            >
              <div className="relative h-28 overflow-hidden bg-gradient-to-br from-volt-700/30 to-neon-600/20">
                {game.banner_url && (
                  <img src={game.banner_url} alt="" className="h-full w-full object-cover opacity-50 transition group-hover:scale-105" />
                )}
                <div className="absolute inset-0 bg-grid-fade" />
                <EntityLogo
                  src={game.logo_url}
                  name={game.name}
                  size="lg"
                  className="absolute -bottom-6 left-5 ring-4 ring-arena-850"
                />
              </div>
              <div className="px-5 pb-5 pt-9">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold text-white group-hover:text-neon-300">{game.name}</h3>
                  <Badge tone="slate">{game.team_size ?? 1}v{game.team_size ?? 1}</Badge>
                </div>
                <p className="mt-1 line-clamp-2 min-h-10 text-sm text-slate-400">
                  {game.description ?? 'No description yet.'}
                </p>
                <div className="mt-3 flex items-center gap-4 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Trophy className="h-3.5 w-3.5 text-volt-400" />
                    {game.tournaments_count ?? 0} tournaments
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-neon-400" />
                    Roster {game.min_roster ?? 1}–{game.max_roster ?? game.team_size ?? 1}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function GameDetail() {
  const { slug = '' } = useParams();
  const [openRule, setOpenRule] = useState<string | null>(null);

  const game = useQuery({
    queryKey: ['game', slug],
    queryFn: () => apiGet<Game>(`/games/${slug}`),
  });

  const tournaments = useQuery({
    queryKey: ['game', slug, 'tournaments'],
    queryFn: () => apiPage<Tournament>('/tournaments', { params: { game: slug } }),
    enabled: Boolean(game.data),
  });

  if (game.isLoading) {
    return (
      <div className="container-page py-10">
        <LoadingState />
      </div>
    );
  }

  if (game.isError || !game.data) {
    return (
      <div className="container-page py-10">
        <ErrorState message="This game could not be found." onRetry={() => void game.refetch()} />
      </div>
    );
  }

  const data = game.data;
  const rules = data.rules ?? [];

  return (
    <div>
      <div className="relative overflow-hidden border-b border-white/[0.06]">
        {data.banner_url && (
          <img src={data.banner_url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-20" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-arena-950/40 to-arena-950" />
        <div className="container-page relative py-12">
          <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
            <EntityLogo src={data.logo_url} name={data.name} size="xl" className="shadow-glow" />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-neon-400">Game</p>
              <h1 className="mt-1 font-display text-4xl font-bold text-white">{data.name}</h1>
              <p className="mt-2 max-w-2xl text-sm text-slate-400">{data.description ?? 'No description yet.'}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge tone="slate">{labelize(data.game_type)}</Badge>
                <Badge tone="violet">{data.team_size ?? 1}v{data.team_size ?? 1}</Badge>
                {(data.platforms ?? []).map((platform) => (
                  <Badge key={platform} tone="cyan">{labelize(platform)}</Badge>
                ))}
                <Badge status={data.is_active ? 'active' : 'inactive'} />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="container-page py-10">
        <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
          <div className="space-y-8">
            <section>
              <SectionHeading title={`${data.name} tournaments`} />
              {tournaments.isLoading ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {Array.from({ length: 2 }).map((_, index) => (
                    <SkeletonCard key={index} />
                  ))}
                </div>
              ) : (tournaments.data?.data.length ?? 0) === 0 ? (
                <EmptyState title="No tournaments for this game yet" description="Check back soon." icon={Trophy} />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {tournaments.data?.data.map((tournament) => (
                    <TournamentCard key={tournament.id} tournament={tournament} />
                  ))}
                </div>
              )}
            </section>

            {rules.length > 0 && (
              <section>
                <SectionHeading title="Rules & format" />
                <div className="space-y-2">
                  {[data.rules ?? []].flat().map((rule, index) => {
                    const title = rule.title ?? rule.name ?? `Rule ${index + 1}`;
                    const isOpen = openRule === `${rule.id ?? index}`;
                    return (
                      <div key={`${rule.id ?? index}`} className="overflow-hidden rounded-xl border border-white/[0.06] bg-arena-850/60">
                        <button
                          type="button"
                          onClick={() => setOpenRule(isOpen ? null : `${rule.id ?? index}`)}
                          className="flex w-full items-center justify-between px-4 py-3 text-left"
                        >
                          <span className="text-sm font-semibold text-white">{title}</span>
                          <ChevronDown className={cn('h-4 w-4 text-slate-500 transition', isOpen && 'rotate-180')} />
                        </button>
                        {isOpen && (
                          <div className="whitespace-pre-line border-t border-white/5 px-4 py-3 text-sm text-slate-400">
                            {rule.description ?? rule.body ?? 'No details specified.'}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>

          <aside className="space-y-4">
            <div className="rounded-2xl border border-white/[0.06] bg-arena-850/60 p-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Match settings</p>
              <div className="mt-3 space-y-2 text-sm">
                <Row label="Scoring" value={labelize(data.scoring_type)} />
                <Row label="Team size" value={`${data.team_size ?? 1} players`} />
                <Row label="Roster" value={`${data.min_roster ?? 1}–${data.max_roster ?? data.team_size ?? 1} players`} />
                <Row label="Match types" value={(data.match_types ?? []).map(labelize).join(', ') || '—'} />
              </div>
            </div>

            {(data.positions ?? []).length > 0 && (
              <div className="rounded-2xl border border-white/[0.06] bg-arena-850/60 p-5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Positions</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(data.positions ?? []).map((position) => (
                    <Badge key={position} tone="slate">{labelize(position)}</Badge>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-slate-500">{label}</span>
      <span className="text-right text-xs font-medium text-slate-300">{value}</span>
    </div>
  );
}
