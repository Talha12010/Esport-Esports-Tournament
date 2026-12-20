import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CreditCard, Wallet } from 'lucide-react';
import { apiGet, apiPage } from '@/lib/api';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/input';
import { EmptyState, ErrorState, LoadingState, PageHeader, Pagination, StatCard } from '@/components/ui/blocks';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import type { PaymentTransaction } from '@/types';

interface PlatformStats {
  platform: {
    revenue_total: number;
    pending_refunds: number;
    pending_refund_amount: number;
    pending_payouts: number;
    pending_payout_amount: number;
  };
}

export function AdminPayments() {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const dashboard = useQuery({
    queryKey: ['admin', 'dashboard', 'payments'],
    queryFn: () => apiGet<PlatformStats>('/admin/dashboard'),
  });

  const payments = useQuery({
    queryKey: ['admin', 'payments', { status, page }],
    queryFn: () => apiPage<PaymentTransaction>('/admin/payments', { params: { status: status || undefined, page } }),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title="Payments"
        description="Audit entry fees, subscriptions, refunds, and prize payout transactions."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Revenue" value={formatCurrency(dashboard.data?.platform.revenue_total ?? 0)} hint="Paid transactions" icon={Wallet} />
        <StatCard label="Refunds" value={dashboard.data?.platform.pending_refunds ?? 0} hint={formatCurrency(dashboard.data?.platform.pending_refund_amount ?? 0)} icon={CreditCard} />
        <StatCard label="Payouts" value={dashboard.data?.platform.pending_payouts ?? 0} hint={formatCurrency(dashboard.data?.platform.pending_payout_amount ?? 0)} icon={Wallet} />
        <StatCard label="Transactions" value={payments.data?.meta?.total ?? 0} hint="All time" icon={CreditCard} />
      </div>

      <Select className="max-w-48" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
        <option value="">All statuses</option>
        {['pending', 'paid', 'failed', 'refunded', 'cancelled'].map((item) => (
          <option key={item} value={item}>{item}</option>
        ))}
      </Select>

      {payments.isLoading ? (
        <LoadingState />
      ) : payments.isError ? (
        <ErrorState onRetry={() => void payments.refetch()} />
      ) : (payments.data?.data.length ?? 0) === 0 ? (
        <EmptyState title="No transactions" description="Payment activity will appear here." icon={Wallet} />
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-arena-850/60">
            <Table>
              <THead>
                <TR>
                  <TH>Reference</TH>
                  <TH>User</TH>
                  <TH>Gateway</TH>
                  <TH>Amount</TH>
                  <TH>Status</TH>
                  <TH>Paid</TH>
                  <TH>Created</TH>
                </TR>
              </THead>
              <TBody>
                {payments.data?.data.map((payment) => (
                  <TR key={payment.id}>
                    <TD>
                      <p className="font-mono text-[11px] text-white">{payment.reference ?? `#${payment.id}`}</p>
                      <p className="text-[10px] text-slate-600">{payment.payable_type?.split('\\').pop() ?? ''}</p>
                    </TD>
                    <TD>
                      <div className="flex items-center gap-2">
                        <Avatar name={payment.user?.name ?? '—'} size="xs" />
                        <span className="text-xs text-slate-300">{payment.user?.name ?? '—'}</span>
                      </div>
                    </TD>
                    <TD className="text-xs text-slate-400">{payment.gateway ?? 'manual'}</TD>
                    <TD className="font-semibold text-white">{formatCurrency(payment.amount, payment.currency)}</TD>
                    <TD><Badge status={payment.status} dot /></TD>
                    <TD className="text-[11px] text-slate-500">{formatDateTime(payment.paid_at)}</TD>
                    <TD className="text-[11px] text-slate-500">{formatDateTime(payment.created_at)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
          <Pagination meta={payments.data?.meta} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
