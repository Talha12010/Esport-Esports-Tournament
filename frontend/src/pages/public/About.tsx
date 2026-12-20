import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Gamepad2, Radio, ShieldCheck, Swords, Trophy, Users } from 'lucide-react';
import { apiPage } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import { buttonVariants } from '@/components/ui/button';
import { EntityLogo } from '@/components/common/Entity';
import { PageHeader } from '@/components/ui/blocks';
import { cn } from '@/lib/cn';
import type { Game, Sponsor, Team, Tournament, User } from '@/types';

const pillars = [
  {
    icon: Trophy,
    title: 'Competition infrastructure',
    body: 'Single and double elimination, round robin, Swiss and battle royale formats with automated seeding and bracket progression.',
  },
  {
    icon: ShieldCheck,
    title: 'Verified results',
    body: 'Every result flows through submission, referee review, dispute handling, and locking before rankings are recalculated.',
  },
  {
    icon: Radio,
    title: 'Broadcast ready',
    body: 'Realtime match channels, public scoreboards, and OBS-friendly overlays keep your audience in sync with the action.',
  },
  {
    icon: Users,
    title: 'Community first',
    body: 'Player profiles, team rosters, invitations, messaging, and follow feeds keep the ecosystem connected between events.',
  },
];

export function About() {
  const tournaments = useQuery({
    queryKey: ['about', 'tournaments'],
    queryFn: () => apiPage<Tournament>('/tournaments', { params: { per_page: 1 } }),
  });

  const players = useQuery({
    queryKey: ['about', 'players'],
    queryFn: () => apiPage<User>('/players', { params: { per_page: 1 } }),
  });

  const teams = useQuery({
    queryKey: ['about', 'teams'],
    queryFn: () => apiPage<Team>('/teams', { params: { per_page: 1 } }),
  });

  const games = useQuery({
    queryKey: ['about', 'games'],
    queryFn: () => apiPage<Game>('/games'),
  });

  const sponsors = useQuery({
    queryKey: ['about', 'sponsors'],
    queryFn: () => apiPage<Sponsor>('/sponsors'),
  });

  const stats = [
    { label: 'Tournaments hosted', value: tournaments.data?.meta?.total },
    { label: 'Registered players', value: players.data?.meta?.total },
    { label: 'Active teams', value: teams.data?.meta?.total },
    { label: 'Supported games', value: games.data?.meta?.total ?? games.data?.data.length },
  ];

  return (
    <div className="container-page py-10">
      <PageHeader
        eyebrow="About ARENA X"
        title="Built for the people who compete"
        description="ARENA X is a full tournament operating system for organizers, referees, players, and sponsors — from registration all the way to prize payout."
      />

      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-white/[0.07] bg-arena-850/70 p-5">
            <p className="font-display text-3xl font-bold text-white">
              {stat.value !== undefined && stat.value !== null ? formatNumber(stat.value) : '—'}
            </p>
            <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{stat.label}</p>
          </div>
        ))}
      </div>

      <section className="mt-14 grid gap-6 lg:grid-cols-2">
        <div className="relative overflow-hidden rounded-3xl border border-white/[0.07] bg-gradient-to-br from-volt-700/20 via-arena-850 to-neon-600/10 p-8">
          <div className="arena-grid absolute inset-0 opacity-30" />
          <div className="relative">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-volt-600 to-neon-500 shadow-glow">
              <Swords className="h-5 w-5 text-white" />
            </span>
            <h2 className="mt-6 font-display text-2xl font-bold text-white">Our mission</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Competitive esports deserves the same operational rigor as traditional sport. ARENA X gives
              organizers the tools to run trustworthy events, gives players a transparent path to climb,
              and gives fans a live window into every bracket.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              No pay-to-win, no hidden adjustments. Rankings move only when verified results are locked,
              and every dispute leaves an audit trail.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {pillars.map((pillar) => (
            <div key={pillar.title} className="rounded-2xl border border-white/[0.07] bg-arena-850/60 p-5">
              <pillar.icon className="h-5 w-5 text-volt-300" />
              <h3 className="mt-3 font-display text-sm font-bold text-white">{pillar.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{pillar.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-14">
        <h2 className="inline-flex items-center gap-2 font-display text-lg font-bold text-white">
          <Gamepad2 className="h-5 w-5 text-neon-400" />
          Titles on the platform
        </h2>
        <div className="mt-4 flex flex-wrap gap-3">
          {(games.data?.data ?? []).map((game) => (
            <Link
              key={game.id}
              to={`/games/${game.slug}`}
              className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-arena-850/70 px-4 py-3 transition hover:border-volt-500/30"
            >
              <EntityLogo src={game.logo_url} name={game.name} size="sm" />
              <span className="text-sm font-semibold text-white">{game.name}</span>
            </Link>
          ))}
        </div>
      </section>

      {(sponsors.data?.data.length ?? 0) > 0 && (
        <section className="mt-14">
          <h2 className="font-display text-lg font-bold text-white">Powered by our partners</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {sponsors.data?.data.map((sponsor) => (
              <a
                key={sponsor.id}
                href={sponsor.website ?? undefined}
                target="_blank"
                rel="noreferrer"
                className="flex h-20 items-center justify-center rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 transition hover:border-white/15"
              >
                <EntityLogo src={sponsor.logo_url} name={sponsor.company_name} size="sm" />
              </a>
            ))}
          </div>
        </section>
      )}

      <section className="mt-14 rounded-3xl border border-volt-500/20 bg-gradient-to-r from-volt-700/20 to-neon-600/10 p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Ready to run your next event?</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-slate-300">
          Create an organizer account, publish a tournament, and let ARENA X handle registrations,
          brackets, officiating, and payouts.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link to="/register" className={cn(buttonVariants())}>
            Get started
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link to="/tournaments" className={cn(buttonVariants({ variant: 'secondary' }))}>
            Explore tournaments
          </Link>
        </div>
      </section>
    </div>
  );
}
