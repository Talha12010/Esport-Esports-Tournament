import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Gavel, Radio, ShieldAlert, Swords } from 'lucide-react';
import { apiGet, apiPage } from '@/lib/api';
import { formatDateTime, labelize } from '@/lib/format';
import { participantName } from '@/lib/entities';
import { useAuth } from '@/contexts/AuthContext';
import { useRealtimeChannels } from '@/hooks/useRealtimeChannels';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/input';
import { Tabs } from '@/components/ui/tabs';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatCard } from '@/components/ui/blocks';
import { MatchConsole } from '@/components/match/MatchConsole';
import { DisputeConsole } from '@/components/dispute/DisputeConsole';
import type { Dispute, GameMatch } from '@/types';

export function RefereeDashboard() {
  const { user } = useAuth();
  const [tab, setTab] = useState('matches');
  const [matchStatus, setMatchStatus] = useState('');
  const [disputeStatus, setDisputeStatus] = useState('open');
  const [selectedMatch, setSelectedMatch] = useState<number | null>(null);
  const [selectedDispute, setSelectedDispute] = useState<number | null>(null);

  const matches = useQuery({
    queryKey: ['matches', 'mine', matchStatus],
    queryFn: () => apiPage<GameMatch>('/matches/mine', { params: { status: matchStatus || undefined } }),
  });

  const disputes = useQuery({
    queryKey: ['disputes', 'referee', disputeStatus],
    queryFn: () => apiPage<Dispute>('/disputes', { params: { status: disputeStatus || undefined } }),
  });

  const refresh = () => {
    void matches.refetch();
    void disputes.refetch();
  };

  useRealtimeChannels(
    user ? [`private-App.Models.User.${user.id}`] : [],
    ['match.updated', 'match.started', 'result.submitted', 'dispute.created', 'dispute.escalated'],
    refresh,
  );

  const rows = matches.data?.data ?? [];
  const live = rows.filter((match) => match.status === 'live').length;
  const pending = rows.filter((match) => ['pending_result', 'under_review'].includes(match.status)).length;
  const disputesRows = disputes.data?.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Official"
        title="Referee console"
        description="Start matches, verify results, and resolve disputes assigned to you."
        actions={
          <Button size="sm" variant="secondary" onClick={refresh}>
            Refresh
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Assigned matches" value={rows.length} icon={Swords} />
        <StatCard label="Live now" value={live} icon={Radio} />
        <StatCard label="Awaiting result" value={pending} icon={Gavel} />
        <StatCard label="Open disputes" value={disputesRows.filter((dispute) => !['resolved', 'rejected'].includes(dispute.status)).length} icon={ShieldAlert} />
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: 'matches', label: 'My matches' },
          { id: 'disputes', label: 'Disputes' },
        ]}
      />

      {tab === 'matches' && (
        <div className="space-y-4">
          <Select className="max-w-52" value={matchStatus} onChange={(event) => setMatchStatus(event.target.value)}>
            <option value="">All statuses</option>
            {['scheduled', 'ready', 'live', 'pending_result', 'under_review', 'disputed', 'completed', 'cancelled'].map((status) => (
              <option key={status} value={status}>{labelize(status)}</option>
            ))}
          </Select>

          {matches.isLoading ? (
            <LoadingState />
          ) : matches.isError ? (
            <ErrorState onRetry={() => void matches.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState
              title="No matches assigned"
              description="Organizers assign referees to matches. Check back once you are scheduled."
              icon={Swords}
            />
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {rows.map((match) => (
                <Card key={match.id} className="transition hover:border-volt-500/30">
                  <CardContent className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link to={`/tournaments/${match.tournament?.slug ?? ''}`} className="truncate text-sm font-semibold text-white hover:text-volt-200">
                          {match.tournament?.title ?? `Tournament #${match.tournament_id}`}
                        </Link>
                        <p className="text-[11px] uppercase tracking-wide text-slate-500">
                          {match.label ?? `Round ${match.round}`} · {formatDateTime(match.scheduled_at)}
                        </p>
                      </div>
                      <Badge status={match.status} dot />
                    </div>
                    <p className="text-sm text-slate-300">
                      {(match.participants ?? [])
                        .map((participant) => `${participant.name ?? participantName(participant.tournament_participant)} ${participant.score}`)
                        .join('  vs  ') || 'Participants TBD'}
                    </p>
                    <div className="flex justify-end">
                      <Button size="sm" variant="secondary" onClick={() => setSelectedMatch(match.id)}>
                        Open console
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'disputes' && (
        <div className="space-y-4">
          <Select className="max-w-52" value={disputeStatus} onChange={(event) => setDisputeStatus(event.target.value)}>
            <option value="">All statuses</option>
            {['open', 'under_review', 'escalated', 'awaiting_evidence', 'resolved', 'rejected'].map((status) => (
              <option key={status} value={status}>{labelize(status)}</option>
            ))}
          </Select>

          {disputes.isLoading ? (
            <LoadingState />
          ) : disputesRows.length === 0 ? (
            <EmptyState title="No disputes" description="Disputes raised in your matches will appear here." icon={ShieldAlert} />
          ) : (
            <div className="space-y-2">
              {disputesRows.map((dispute) => (
                <button
                  key={dispute.id}
                  type="button"
                  onClick={() => setSelectedDispute(dispute.id)}
                  className="flex w-full flex-col gap-2 rounded-xl border border-white/[0.06] bg-arena-850/60 p-4 text-left transition hover:border-volt-500/30 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">{dispute.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {labelize(dispute.category)} · {dispute.tournament?.title ?? `Tournament #${dispute.tournament_id}`} · {formatDateTime(dispute.created_at)}
                    </p>
                  </div>
                  <Badge status={dispute.status} dot />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <MatchConsole
        matchId={selectedMatch}
        open={Boolean(selectedMatch)}
        onClose={() => setSelectedMatch(null)}
        onChanged={refresh}
      />
      <DisputeConsole
        disputeId={selectedDispute}
        open={Boolean(selectedDispute)}
        onClose={() => setSelectedDispute(null)}
        onChanged={refresh}
      />
    </div>
  );
}
