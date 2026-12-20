import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ClipboardList, RotateCcw, Undo2 } from 'lucide-react';
import { apiPage, apiPost, errorMessage } from '@/lib/api';
import { formatDate, formatCurrency, labelize } from '@/lib/format';
import { useToast } from '@/contexts/ToastContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Tabs } from '@/components/ui/tabs';
import { EmptyState, ErrorState, PageHeader, Pagination } from '@/components/ui/blocks';
import { SkeletonRows } from '@/components/ui/skeleton';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import type { Registration } from '@/types';

const tabs = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'waitlisted', label: 'Waitlisted' },
  { id: 'withdrawn', label: 'Withdrawn' },
];

export function DashboardRegistrations() {
  const toast = useToast();
  const [tab, setTab] = useState('all');
  const [page, setPage] = useState(1);
  const [refundId, setRefundId] = useState<number | null>(null);
  const [reason, setReason] = useState('');

  const registrations = useQuery({
    queryKey: ['registrations', 'mine', { page }],
    queryFn: () => apiPage<Registration>('/my/registrations', { params: { page } }),
  });

  const withdraw = useMutation({
    mutationFn: (id: number) => apiPost(`/registrations/${id}/withdraw`),
    onSuccess: () => {
      toast.success('Registration withdrawn');
      void registrations.refetch();
    },
    onError: (error) => toast.error('Could not withdraw', errorMessage(error)),
  });

  const refund = useMutation({
    mutationFn: () => apiPost(`/registrations/${refundId}/refunds`, { reason }),
    onSuccess: () => {
      toast.success('Refund requested', 'An organizer or admin will review it.');
      setRefundId(null);
      setReason('');
      void registrations.refetch();
    },
    onError: (error) => toast.error('Could not request refund', errorMessage(error)),
  });

  const filtered = (registrations.data?.data ?? []).filter((registration) =>
    tab === 'all' ? true : registration.status === tab,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Competition"
        title="My registrations"
        description="Track approval status, payment, seeding, and refunds for every event you entered."
      />

      <Tabs
        value={tab}
        onChange={(value) => {
          setTab(value);
          setPage(1);
        }}
        items={tabs}
      />

      {registrations.isLoading ? (
        <SkeletonRows rows={6} />
      ) : registrations.isError ? (
        <ErrorState onRetry={() => void registrations.refetch()} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No registrations"
          description="Register for a tournament to see it here."
          icon={ClipboardList}
          action={
            <Link to="/tournaments" className="text-sm font-semibold text-volt-300 hover:text-volt-200">
              Browse tournaments →
            </Link>
          }
        />
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-arena-850/60">
            <Table>
              <THead>
                <TR>
                  <TH>Tournament</TH>
                  <TH>Entrant</TH>
                  <TH>Status</TH>
                  <TH>Payment</TH>
                  <TH>Seed</TH>
                  <TH>Registered</TH>
                  <TH className="text-right">Actions</TH>
                </TR>
              </THead>
              <TBody>
                {filtered.map((registration) => (
                  <TR key={registration.id}>
                    <TD>
                      <Link to={`/tournaments/${registration.tournament?.slug}`} className="font-semibold text-white hover:text-volt-200">
                        {registration.tournament?.title ?? `Tournament #${registration.tournament_id}`}
                      </Link>
                      <p className="text-[11px] text-slate-500">
                        {registration.tournament?.game?.name ?? '—'} · {registration.tournament?.format ? labelize(registration.tournament.format) : ''}
                      </p>
                    </TD>
                    <TD className="text-sm text-slate-300">
                      {registration.team?.name ?? registration.user?.name ?? 'Solo entry'}
                    </TD>
                    <TD><Badge status={registration.status} dot /></TD>
                    <TD>
                      <Badge status={registration.payment_status ?? 'pending'} />
                      {registration.entry_fee_payment && (
                        <p className="mt-1 text-[11px] text-slate-500">
                          {formatCurrency(registration.entry_fee_payment.amount, registration.entry_fee_payment.currency ?? 'USD')}
                        </p>
                      )}
                    </TD>
                    <TD className="text-sm text-slate-400">{registration.seed ?? '—'}</TD>
                    <TD className="text-xs text-slate-400">{formatDate(registration.created_at)}</TD>
                    <TD className="text-right">
                      {!['withdrawn', 'rejected'].includes(registration.status) && (
                        <div className="flex justify-end gap-1.5">
                          <Button size="sm" variant="ghost" onClick={() => withdraw.mutate(registration.id)}>
                            <Undo2 className="h-3.5 w-3.5" />
                            Withdraw
                          </Button>
                          {registration.payment_status === 'paid' && (
                            <Button size="sm" variant="ghost" onClick={() => setRefundId(registration.id)}>
                              <RotateCcw className="h-3.5 w-3.5" />
                              Refund
                            </Button>
                          )}
                        </div>
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
          <Pagination meta={registrations.data?.meta} onPageChange={setPage} />
        </>
      )}

      <Modal
        open={Boolean(refundId)}
        onClose={() => setRefundId(null)}
        title="Request a refund"
        description="Refunds require organizer or administrator approval."
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="refund-reason">Reason</Label>
            <textarea
              id="refund-reason"
              className="min-h-24 w-full rounded-lg border border-white/10 bg-arena-900/70 px-3 py-2 text-sm text-white outline-none focus:border-volt-500/50"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Explain why you are requesting a refund…"
            />
          </div>
          <Button className="w-full" disabled={!reason.trim()} loading={refund.isPending} onClick={() => refund.mutate()}>
            Submit request
          </Button>
        </div>
      </Modal>
    </div>
  );
}
