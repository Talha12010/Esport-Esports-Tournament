import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Search, Users } from 'lucide-react';
import { apiPage, apiPatch, errorMessage } from '@/lib/api';
import { formatDate, labelize } from '@/lib/format';
import { useToast } from '@/contexts/ToastContext';
import { EntityLogo } from '@/components/common/Entity';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { EmptyState, ErrorState, LoadingState, PageHeader, Pagination } from '@/components/ui/blocks';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import type { Team } from '@/types';

export function AdminTeams() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const teams = useQuery({
    queryKey: ['admin', 'teams', { query, status, page }],
    queryFn: () => apiPage<Team>('/admin/teams', { params: { q: query || undefined, status: status || undefined, page } }),
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Record<string, unknown> }) => apiPatch(`/admin/teams/${id}`, payload),
    onSuccess: () => {
      toast.success('Team updated');
      void teams.refetch();
    },
    onError: (error) => toast.error('Could not update team', errorMessage(error)),
  });

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Community" title="Teams" description="Moderate organizations, status, and roster lock periods." />

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(q);
          setPage(1);
        }}
      >
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <Input className="pl-9" placeholder="Search teams" value={q} onChange={(event) => setQ(event.target.value)} />
        </div>
        <Select className="max-w-40" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {['active', 'inactive', 'disbanded'].map((item) => (
            <option key={item} value={item}>{labelize(item)}</option>
          ))}
        </Select>
        <Button size="sm" type="submit" variant="secondary">Search</Button>
      </form>

      {teams.isLoading ? (
        <LoadingState />
      ) : teams.isError ? (
        <ErrorState onRetry={() => void teams.refetch()} />
      ) : (teams.data?.data.length ?? 0) === 0 ? (
        <EmptyState title="No teams" description="No organizations match the filters." icon={Users} />
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-arena-850/60">
            <Table>
              <THead>
                <TR>
                  <TH>Team</TH>
                  <TH>Game</TH>
                  <TH>Members</TH>
                  <TH>Status</TH>
                  <TH>Roster lock</TH>
                  <TH>Created</TH>
                </TR>
              </THead>
              <TBody>
                {teams.data?.data.map((team) => (
                  <TR key={team.id}>
                    <TD>
                      <div className="flex items-center gap-2">
                        <EntityLogo name={team.name} src={team.logo_url} size="xs" />
                        <div>
                          <p className="font-semibold text-white">{team.name}</p>
                          <p className="text-[11px] text-slate-500">@{team.slug}</p>
                        </div>
                      </div>
                    </TD>
                    <TD className="text-xs text-slate-400">{team.game?.name ?? '—'}</TD>
                    <TD className="text-xs text-slate-300">{team.members_count ?? 0}</TD>
                    <TD>
                      <Select
                        className="h-8 w-32 text-[11px]"
                        value={team.status ?? 'active'}
                        onChange={(event) => update.mutate({ id: team.id, payload: { status: event.target.value, roster_locked: Boolean(team.roster_locked) } })}
                      >
                        {['active', 'inactive', 'disbanded'].map((item) => (
                          <option key={item} value={item}>{labelize(item)}</option>
                        ))}
                      </Select>
                    </TD>
                    <TD>
                      <button
                        type="button"
                        onClick={() => update.mutate({ id: team.id, payload: { status: team.status ?? 'active', roster_locked: !team.roster_locked } })}
                      >
                        <Badge tone={team.roster_locked ? 'amber' : 'slate'}>{team.roster_locked ? 'Locked' : 'Open'}</Badge>
                      </button>
                    </TD>
                    <TD className="text-xs text-slate-500">{formatDate(team.created_at)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
          <Pagination meta={teams.data?.meta} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
