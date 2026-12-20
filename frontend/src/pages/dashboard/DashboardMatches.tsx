import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Swords } from 'lucide-react';
import { apiPage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { participantName } from '@/lib/entities';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, PageHeader, Pagination } from '@/components/ui/blocks';
import { SkeletonRows } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { MatchConsole } from '@/components/match/MatchConsole';
import type { GameMatch } from '@/types';

const tabs = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'completed', label: 'Completed' },
];

export function DashboardMatches() {
  const [tab, setTab] = useState('all');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number | null>(null);

  const matches = useQuery({
    queryKey: ['matches', 'mine', { page }],
    queryFn: () => apiPage<GameMatch>('/matches/mine', { params: { page } }),
  });

  const filtered = (matches.data?.data ?? []).filter((match) => {
    if (tab === 'active') return ['live', 'pending_result', 'under_review', 'disputed', 'ready'].includes(match.status);
    if (tab === 'upcoming') return ['scheduled', 'ready'].includes(match.status);
    if (tab === 'completed') return ['completed', 'cancelled'].includes(match.status);
    return true;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Competition"
        title="My matches"
        description="Track your schedule, submit results, and coordinate with opponents and officials."
      />

      <Tabs value={tab} onChange={(value) => { setTab(value); setPage(1); }} items={tabs} />

      {matches.isLoading ? (
        <SkeletonRows rows={8} />
      ) : matches.isError ? (
        <ErrorState onRetry={() => void matches.refetch()} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matches here"
          description="Matches appear once you are registered for a published tournament."
          icon={Swords}
        />
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-arena-850/60">
            <Table>
              <THead>
                <TR>
                  <TH>Match</TH>
                  <TH>Participants</TH>
                  <TH>Status</TH>
                  <TH>Schedule</TH>
                  <TH className="text-right">Action</TH>
                </TR>
              </THead>
              <TBody>
                {filtered.map((match) => (
                  <TR key={match.id}>
                    <TD>
                      <p className="font-semibold text-white">{match.tournament?.title ?? `Match #${match.id}`}</p>
                      <p className="text-[11px] text-slate-500">
                        {match.label ?? `Round ${match.round}`} · Bo{match.best_of ?? 1}
                      </p>
                    </TD>
                    <TD>
                      <div className="space-y-0.5">
                        {(match.participants ?? []).map((participant) => (
                          <p key={participant.id} className="text-xs">
                            <span className={cn(participant.is_winner ? 'font-semibold text-emerald-300' : 'text-slate-300')}>
                              {participant.name ?? participantName(participant.tournament_participant)}
                            </span>
                            <span className="ml-2 font-display font-bold text-white">{participant.score}</span>
                          </p>
                        ))}
                      </div>
                    </TD>
                    <TD>
                      <Badge status={match.status} dot />
                    </TD>
                    <TD className="text-xs text-slate-400">{formatDateTime(match.scheduled_at)}</TD>
                    <TD className="text-right">
                      <Button size="sm" variant="secondary" onClick={() => setSelected(match.id)}>
                        Open
                      </Button>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
          <Pagination meta={matches.data?.meta} onPageChange={setPage} />
        </>
      )}

      <MatchConsole
        matchId={selected}
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        onChanged={() => void matches.refetch()}
      />
    </div>
  );
}
