import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { SlidersHorizontal, Star, Trophy } from 'lucide-react';
import { apiPage, apiPatch, errorMessage } from '@/lib/api';
import { formatDate, labelize } from '@/lib/format';
import { useToast } from '@/contexts/ToastContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { EmptyState, ErrorState, LoadingState, PageHeader, Pagination } from '@/components/ui/blocks';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import type { Tournament } from '@/types';

const statuses = ['draft', 'published', 'registration_open', 'registration_closed', 'live', 'completed', 'suspended', 'cancelled'];

export function AdminTournaments() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const tournaments = useQuery({
    queryKey: ['admin', 'tournaments', { query, status, page }],
    queryFn: () =>
      apiPage<Tournament>('/admin/tournaments', {
        params: { q: query || undefined, status: status || undefined, page },
      }),
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Record<string, unknown> }) =>
      apiPatch(`/admin/tournaments/${id}`, payload),
    onSuccess: () => {
      toast.success('Tournament updated');
      void tournaments.refetch();
    },
    onError: (error) => toast.error('Could not update tournament', errorMessage(error)),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Moderation"
        title="Tournaments"
        description="Review organizer events, moderate status, and feature the best competitions."
      />

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(q);
          setPage(1);
        }}
      >
        <Input className="min-w-52 flex-1" placeholder="Search tournaments" value={q} onChange={(event) => setQ(event.target.value)} />
        <Select className="max-w-52" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {statuses.map((item) => (
            <option key={item} value={item}>{labelize(item)}</option>
          ))}
        </Select>
        <Button size="sm" type="submit" variant="secondary">
          <SlidersHorizontal className="h-4 w-4" />
          Filter
        </Button>
      </form>

      {tournaments.isLoading ? (
        <LoadingState />
      ) : tournaments.isError ? (
        <ErrorState onRetry={() => void tournaments.refetch()} />
      ) : (tournaments.data?.data.length ?? 0) === 0 ? (
        <EmptyState title="No tournaments" description="No events match the current filters." icon={Trophy} />
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-arena-850/60">
            <Table>
              <THead>
                <TR>
                  <TH>Event</TH>
                  <TH>Organizer</TH>
                  <TH>Starts</TH>
                  <TH>Status</TH>
                  <TH>Featured</TH>
                  <TH className="text-right">Open</TH>
                </TR>
              </THead>
              <TBody>
                {tournaments.data?.data.map((tournament) => (
                  <TR key={tournament.id}>
                    <TD>
                      <p className="font-semibold text-white">{tournament.title}</p>
                      <p className="text-[11px] text-slate-500">
                        {tournament.game?.name ?? 'Multi-game'} · {tournament.registrations_count ?? 0} registrations
                      </p>
                    </TD>
                    <TD className="text-xs text-slate-400">{tournament.organizer?.name ?? `Organizer #${tournament.organizer_id}`}</TD>
                    <TD className="whitespace-nowrap text-xs text-slate-400">{formatDate(tournament.starts_at)}</TD>
                    <TD>
                      <Select
                        className="h-8 w-40 text-[11px]"
                        value={tournament.status}
                        onChange={(event) => update.mutate({ id: tournament.id, payload: { status: event.target.value, is_featured: Boolean(tournament.is_featured) } })}
                      >
                        {statuses.map((item) => (
                          <option key={item} value={item}>{labelize(item)}</option>
                        ))}
                      </Select>
                    </TD>
                    <TD>
                      <button
                        type="button"
                        onClick={() => update.mutate({ id: tournament.id, payload: { status: tournament.status, is_featured: !tournament.is_featured } })}
                        className={tournament.is_featured ? 'text-volt-300' : 'text-slate-600 hover:text-slate-300'}
                        aria-label="Toggle featured"
                      >
                        <Star className={tournament.is_featured ? 'h-4 w-4 fill-current' : 'h-4 w-4'} />
                      </button>
                    </TD>
                    <TD className="text-right">
                      <Link to={`/dashboard/organizer/tournaments/${tournament.id}`} className="text-xs font-semibold text-volt-300 hover:text-volt-200">
                        Manage
                      </Link>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
          <Pagination meta={tournaments.data?.meta} onPageChange={setPage} />
        </>
      )}

      <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
        <Badge status="suspended" /> Suspend events to hide them from public listings while preserving records.
      </p>
    </div>
  );
}
