import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ExternalLink, Handshake, ShieldCheck } from 'lucide-react';
import { apiPage, apiPatch, errorMessage } from '@/lib/api';
import { formatDate, labelize } from '@/lib/format';
import { useToast } from '@/contexts/ToastContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { EmptyState, ErrorState, LoadingState, PageHeader, Pagination } from '@/components/ui/blocks';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import type { Sponsor } from '@/types';

export function AdminSponsors() {
  const toast = useToast();
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);

  const sponsors = useQuery({
    queryKey: ['admin', 'sponsors', { status, page }],
    queryFn: () => apiPage<Sponsor>('/admin/sponsors', { params: { status: status || undefined, page } }),
  });

  const update = useMutation({
    mutationFn: ({ id, status: nextStatus }: { id: number; status: string }) =>
      apiPatch(`/admin/sponsors/${id}`, { status: nextStatus }),
    onSuccess: () => {
      toast.success('Sponsor updated');
      void sponsors.refetch();
    },
    onError: (error) => toast.error('Could not update sponsor', errorMessage(error)),
  });

  const visible = (sponsors.data?.data ?? []).filter((sponsor) =>
    q ? sponsor.company_name.toLowerCase().includes(q.toLowerCase()) : true,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Partnerships"
        title="Sponsors"
        description="Review sponsor profiles and control marketplace access."
      />

      <div className="flex flex-wrap items-center gap-2">
        <Select className="max-w-48" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
          <option value="">All sponsors</option>
          {['pending', 'approved', 'rejected', 'suspended'].map((item) => (
            <option key={item} value={item}>{labelize(item)}</option>
          ))}
        </Select>
        <Input className="max-w-64" placeholder="Search company" value={q} onChange={(event) => setQ(event.target.value)} />
      </div>

      {sponsors.isLoading ? (
        <LoadingState />
      ) : sponsors.isError ? (
        <ErrorState onRetry={() => void sponsors.refetch()} />
      ) : visible.length === 0 ? (
        <EmptyState title="No sponsors" description="Sponsor applications will appear here." icon={Handshake} />
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-arena-850/60">
            <Table>
              <THead>
                <TR>
                  <TH>Company</TH>
                  <TH>Category</TH>
                  <TH>Website</TH>
                  <TH>Status</TH>
                  <TH>Joined</TH>
                  <TH className="text-right">Actions</TH>
                </TR>
              </THead>
              <TBody>
                {visible.map((sponsor) => (
                  <TR key={sponsor.id}>
                    <TD>
                      <p className="font-semibold text-white">{sponsor.company_name}</p>
                      <p className="text-[11px] text-slate-500">/{sponsor.slug}</p>
                    </TD>
                    <TD className="text-xs text-slate-400">{sponsor.category ?? '—'}</TD>
                    <TD>
                      {sponsor.website ? (
                        <a href={sponsor.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-volt-300 hover:text-volt-200">
                          Visit <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-xs text-slate-600">—</span>
                      )}
                    </TD>
                    <TD><Badge status={sponsor.status ?? 'pending'} dot /></TD>
                    <TD className="text-xs text-slate-500">{formatDate(sponsor.created_at)}</TD>
                    <TD className="text-right">
                      <div className="flex justify-end gap-1">
                        {sponsor.status !== 'approved' && (
                          <Button size="sm" onClick={() => update.mutate({ id: sponsor.id, status: 'approved' })}>Approve</Button>
                        )}
                        {sponsor.status !== 'rejected' && (
                          <Button size="sm" variant="ghost" onClick={() => update.mutate({ id: sponsor.id, status: 'rejected' })}>Reject</Button>
                        )}
                        {sponsor.status === 'approved' && (
                          <Button size="sm" variant="secondary" onClick={() => update.mutate({ id: sponsor.id, status: 'suspended' })}>Suspend</Button>
                        )}
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
          <Pagination meta={sponsors.data?.meta} onPageChange={setPage} />
        </>
      )}

      <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
        <ShieldCheck className="h-3.5 w-3.5 text-volt-300" />
        Approved sponsors can apply to tournaments; organizers make the final campaign decision.
      </p>
    </div>
  );
}
