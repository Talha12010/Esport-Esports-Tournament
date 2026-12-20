import { Link } from 'react-router-dom';
import { CalendarDays, Coins, Swords, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { EntityLogo } from '@/components/common/Entity';
import { cn } from '@/lib/cn';
import { formatCurrency, formatDate, labelize } from '@/lib/format';
import type { Tournament } from '@/types';

export function TournamentCard({ tournament, className }: { tournament: Tournament; className?: string }) {
  const registered = tournament.participants_count ?? tournament.registrations_count ?? 0;

  return (
    <Link
      to={`/tournaments/${tournament.slug}`}
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-2xl border border-white/[0.07] bg-arena-850/80 transition-all hover:-translate-y-0.5 hover:border-volt-500/30 hover:shadow-glow',
        className,
      )}
    >
      <div className="relative h-32 overflow-hidden bg-gradient-to-br from-volt-700/30 via-arena-800 to-neon-600/15">
        {tournament.banner_url && (
          <img
            src={tournament.banner_url}
            alt={tournament.title}
            className="h-full w-full object-cover opacity-70 transition duration-500 group-hover:scale-105 group-hover:opacity-90"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-arena-850 via-transparent to-transparent" />
        <div className="absolute left-4 top-4 flex items-center gap-2">
          <Badge status={tournament.status} dot />
          {tournament.is_featured && <Badge tone="violet">Featured</Badge>}
        </div>
        <div className="absolute -bottom-6 right-4">
          <EntityLogo src={tournament.logo_url} name={tournament.title} size="lg" className="border-arena-700 shadow-lg" />
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4 pt-5">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <span>{tournament.game?.name ?? 'Multi-game'}</span>
          <span className="text-slate-700">•</span>
          <span>{labelize(tournament.format)}</span>
        </div>
        <h3 className="mt-1.5 line-clamp-1 font-display text-lg font-bold text-white transition group-hover:text-volt-200">
          {tournament.title}
        </h3>

        <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Coins className="h-3.5 w-3.5 text-volt-400" />
            {formatCurrency(tournament.prize_pool, tournament.currency)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-neon-400" />
            {registered}/{tournament.max_participants ?? '∞'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="h-3.5 w-3.5 text-slate-500" />
            {formatDate(tournament.starts_at, 'MMM d')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Swords className="h-3.5 w-3.5 text-slate-500" />
            {tournament.participant_type === 'solo' ? 'Solo' : 'Teams'}
          </span>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-white/5 pt-3">
          <span className="text-xs text-slate-500">
            Entry {Number(tournament.entry_fee) > 0 ? formatCurrency(tournament.entry_fee, tournament.currency) : 'Free'}
          </span>
          <span className="text-xs font-semibold text-volt-300 transition group-hover:text-volt-200">View cup →</span>
        </div>
      </div>
    </Link>
  );
}
