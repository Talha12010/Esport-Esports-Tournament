import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  CalendarClock,
  ClipboardCheck,
  Download,
  Plus,
  Radio,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import { apiGet, apiPage, downloadFile, errorMessage } from '@/lib/api';
import { useToast } from '@/contexts/ToastContext';
import { cn } from '@/lib/cn';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { participantName } from '@/lib/entities';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EntityLogo } from '@/components/common/Entity';
import { EmptyState, LoadingState, PageHeader, StatCard } from '@/components/ui/blocks';
import type { GameMatch, Registration, Tournament } from '@/types';

interface OrganizerDashboard {
  tournaments: { total: number; live: number; registration_open: number; draft: number; completed: number };
  registrations: { pending: number; approved: number; waitlisted: number; total: number };
  matches: { total: number; live: number; awaiting_result: number };
  revenue: number;
  open_disputes: number;
  registrations_by_day: Record<string, number>;
  upcoming_matches: GameMatch[];
  pending_registrations: Registration[];
  recent_disputes: { id: number; title: string; status: string }[];
}

export function OrganizerTournaments() {
  const toast = useToast();
  const [exporting, setExporting] = useState(false);

  const dashboard = useQuery({
    queryKey: ['organizer', 'dashboard'],
    queryFn: () => apiGet<OrganizerDashboard>('/organizer/dashboard'),
  });

  const tournaments = useQuery({
    queryKey: ['tournaments', 'mine'],
    queryFn: () => apiPage<Tournament>('/tournaments', { params: { mine: 1, per_page: 50 } }),
  });

  const exportAnalytics = async () => {
    setExporting(true);
    try {
      await downloadFile('/organizer/export/analytics', 'organizer-analytics.csv');
      toast.success('Export ready', 'Analytics downloaded as CSV.');
    } catch (error) {
      toast.error('Export failed', errorMessage(error));
    } finally {
      setExporting(false);
    }
  };

  const data = dashboard.data;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Organizer hub"
        title="Tournament operations"
        description="Publish events, approve entrants, run brackets, and settle prizes."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={exportAnalytics} disabled={exporting}>
              <Download className="h-4 w-4" />
              Export analytics
            </Button>
            <Link to="/dashboard/organizer/new" className={cn(buttonVariants({ size: 'sm' }))}>
              <Plus className="h-4 w-4" />
              New tournament
            </Link>
          </div>
        }
      />

      {dashboard.isLoading ? (
        <LoadingState />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Tournaments" value={data?.tournaments.total ?? 0} hint={`${data?.tournaments.live ?? 0} live · ${data?.tournaments.registration_open ?? 0} open`} icon={Trophy} />
          <StatCard label="Pending registrations" value={data?.registrations.pending ?? 0} hint={`${data?.registrations.total ?? 0} total`} icon={ClipboardCheck} />
          <StatCard label="Awaiting results" value={data?.matches.awaiting_result ?? 0} hint={`${data?.matches.live ?? 0} live matches`} icon={Radio} />
          <StatCard label="Entry revenue" value={formatCurrency(data?.revenue ?? 0)} hint={`${data?.open_disputes ?? 0} open disputes`} icon={Wallet} />
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Your tournaments</CardTitle>
            <Trophy className="h-4 w-4 text-volt-300" />
          </CardHeader>
          <CardContent className="space-y-2">
            {tournaments.isLoading ? (
              <LoadingState />
            ) : (tournaments.data?.data.length ?? 0) === 0 ? (
              <EmptyState title="No tournaments yet" description="Create your first event to get started." icon={Trophy} />
            ) : (
              tournaments.data?.data.map((tournament) => (
                <div key={tournament.id} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                  <EntityLogo src={tournament.logo_url} name={tournament.title} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/dashboard/organizer/tournaments/${tournament.id}`} className="truncate text-sm font-semibold text-white hover:text-volt-200">
                        {tournament.title}
                      </Link>
                      <Badge status={tournament.status} />
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {tournament.game?.name ?? 'Multi-game'} · {tournament.participants_count ?? 0} participants ·{' '}
                      {formatDateTime(tournament.starts_at)}
                    </p>
                  </div>
                  <Link to={`/dashboard/organizer/tournaments/${tournament.id}`} className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}>
                    Manage
                  </Link>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Pending entrants</CardTitle>
              <Users className="h-4 w-4 text-neon-400" />
            </CardHeader>
            <CardContent className="space-y-2">
              {(data?.pending_registrations.length ?? 0) === 0 ? (
                <p className="text-sm text-slate-500">No pending registrations.</p>
              ) : (
                data?.pending_registrations.slice(0, 5).map((registration) => (
                  <div key={registration.id} className="rounded-lg bg-white/[0.03] px-3 py-2">
                    <p className="truncate text-sm font-semibold text-white">{registration.team?.name ?? registration.user?.name ?? 'Entrant'}</p>
                    <p className="text-[11px] text-slate-500">{registration.tournament?.title ?? 'Tournament'}</p>
                  </div>
                ))
              )}
              <Link to="/dashboard/organizer" className="inline-flex text-xs font-semibold text-volt-300 hover:text-volt-200">
                Open an event to review →
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Upcoming matches</CardTitle>
              <CalendarClock className="h-4 w-4 text-slate-400" />
            </CardHeader>
            <CardContent className="space-y-2">
              {(data?.upcoming_matches.length ?? 0) === 0 ? (
                <p className="text-sm text-slate-500">No scheduled matches.</p>
              ) : (
                data?.upcoming_matches.slice(0, 4).map((match) => (
                  <div key={match.id} className="rounded-lg bg-white/[0.03] px-3 py-2">
                    <p className="truncate text-sm text-white">
                      {match.participants?.map((participant) => participantName(participant.tournament_participant)).join(' vs ')}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {match.tournament?.title ?? ''} · {formatDateTime(match.scheduled_at)}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
