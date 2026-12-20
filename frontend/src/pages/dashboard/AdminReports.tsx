import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, Flag } from 'lucide-react';
import { apiPage, apiPatch, errorMessage } from '@/lib/api';
import { formatDateTime, labelize } from '@/lib/format';
import { useToast } from '@/contexts/ToastContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { EmptyState, ErrorState, LoadingState, PageHeader, Pagination } from '@/components/ui/blocks';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import type { Report } from '@/types';

export function AdminReports() {
  const toast = useToast();
  const [status, setStatus] = useState('open');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Report | null>(null);
  const [draft, setDraft] = useState({ status: 'investigating', resolution: '' });

  const reports = useQuery({
    queryKey: ['admin', 'reports', { status, page }],
    queryFn: () => apiPage<Report>('/admin/reports', { params: { status: status || undefined, page } }),
  });

  const visible = (reports.data?.data ?? []).filter((report) =>
    q ? `${report.category} ${report.description} ${report.reporter?.name ?? ''}`.toLowerCase().includes(q.toLowerCase()) : true,
  );

  const resolve = useMutation({
    mutationFn: () =>
      apiPatch(`/admin/reports/${selected?.id}`, {
        status: draft.status,
        resolution: draft.resolution || null,
      }),
    onSuccess: () => {
      toast.success('Report updated');
      setSelected(null);
      void reports.refetch();
    },
    onError: (error) => toast.error('Could not update report', errorMessage(error)),
  });

  const openReport = (report: Report) => {
    setSelected(report);
    setDraft({ status: report.status === 'open' ? 'investigating' : report.status, resolution: report.resolution ?? '' });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Trust & safety"
        title="Reports"
        description="Triage player, team, and tournament reports submitted by the community."
      />

      <div className="flex flex-wrap items-center gap-2">
        <Select className="max-w-48" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
          <option value="">All reports</option>
          {['open', 'investigating', 'resolved', 'dismissed'].map((item) => (
            <option key={item} value={item}>{labelize(item)}</option>
          ))}
        </Select>
        <Input className="max-w-64" placeholder="Filter visible results" value={q} onChange={(event) => setQ(event.target.value)} />
      </div>

      {reports.isLoading ? (
        <LoadingState />
      ) : reports.isError ? (
        <ErrorState onRetry={() => void reports.refetch()} />
      ) : visible.length === 0 ? (
        <EmptyState title="No reports" description="The moderation queue is clear." icon={Flag} />
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-arena-850/60">
            <Table>
              <THead>
                <TR>
                  <TH>Report</TH>
                  <TH>Reporter</TH>
                  <TH>Subject</TH>
                  <TH>Status</TH>
                  <TH>Created</TH>
                  <TH className="text-right">Action</TH>
                </TR>
              </THead>
              <TBody>
                {visible.map((report) => (
                  <TR key={report.id}>
                    <TD className="max-w-sm">
                      <p className="font-semibold text-white">{labelize(report.category)}</p>
                      <p className="line-clamp-2 text-[11px] text-slate-500">{report.description}</p>
                    </TD>
                    <TD className="text-xs text-slate-400">{report.reporter?.name ?? `User #${report.reporter_id}`}</TD>
                    <TD className="text-xs text-slate-400">
                      {report.subject_type.split('\\').pop()} #{report.subject_id}
                    </TD>
                    <TD><Badge status={report.status} dot /></TD>
                    <TD className="whitespace-nowrap text-xs text-slate-500">{formatDateTime(report.created_at)}</TD>
                    <TD className="text-right">
                      <Button size="sm" variant="secondary" onClick={() => openReport(report)}>Review</Button>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
          <Pagination meta={reports.data?.meta} onPageChange={setPage} />
        </>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Review report"
        description={selected ? `${labelize(selected.category)} · reported by ${selected.reporter?.name ?? 'user'}` : undefined}
        footer={
          <>
            <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>Cancel</Button>
            <Button size="sm" loading={resolve.isPending} onClick={() => resolve.mutate()}>Update report</Button>
          </>
        }
      >
        {selected && (
          <div className="space-y-4">
            <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                {selected.description}
              </p>
              {selected.resolution && <p className="mt-2 text-[11px] text-slate-500">Previous resolution: {selected.resolution}</p>}
            </div>
            <div>
              <Label htmlFor="report-status">Status</Label>
              <Select id="report-status" value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value })}>
                {['investigating', 'resolved', 'dismissed'].map((item) => (
                  <option key={item} value={item}>{labelize(item)}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="report-resolution">Resolution notes</Label>
              <Textarea id="report-resolution" rows={4} value={draft.resolution} onChange={(event) => setDraft({ ...draft, resolution: event.target.value })} />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
