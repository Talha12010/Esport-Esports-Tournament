import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, History, Search } from 'lucide-react';
import { apiPage } from '@/lib/api';
import { formatDateTime, labelize } from '@/lib/format';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Tabs } from '@/components/ui/tabs';
import { EmptyState, ErrorState, LoadingState, PageHeader, Pagination } from '@/components/ui/blocks';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import type { ActivityLog, AuditLog } from '@/types';

export function AdminLogs() {
  const [tab, setTab] = useState('audit');
  const [action, setAction] = useState('');
  const [appliedAction, setAppliedAction] = useState('');
  const [userId, setUserId] = useState('');
  const [type, setType] = useState('');
  const [auditPage, setAuditPage] = useState(1);
  const [activityPage, setActivityPage] = useState(1);

  const audit = useQuery({
    queryKey: ['admin', 'audit-logs', { appliedAction, userId, auditPage }],
    queryFn: () =>
      apiPage<AuditLog>('/admin/audit-logs', {
        params: {
          action: appliedAction || undefined,
          user_id: userId || undefined,
          page: auditPage,
        },
      }),
    enabled: tab === 'audit',
  });

  const activity = useQuery({
    queryKey: ['admin', 'activity-logs', { type, activityPage }],
    queryFn: () =>
      apiPage<ActivityLog>('/admin/activity-logs', {
        params: { type: type || undefined, page: activityPage },
      }),
    enabled: tab === 'activity',
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Security"
        title="Logs"
        description="Trace administrative changes and platform activity for compliance and debugging."
      />

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: 'audit', label: 'Audit trail' },
          { id: 'activity', label: 'Activity feed' },
        ]}
      />

      {tab === 'audit' && (
        <div className="space-y-4">
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setAppliedAction(action);
              setAuditPage(1);
            }}
          >
            <div className="relative min-w-52 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <Input className="pl-9" placeholder="Filter by action e.g. admin.user" value={action} onChange={(event) => setAction(event.target.value)} />
            </div>
            <Input
              className="w-40"
              placeholder="User ID"
              inputMode="numeric"
              value={userId}
              onChange={(event) => {
                setUserId(event.target.value.replace(/\D/g, ''));
                setAuditPage(1);
              }}
            />
            <Button size="sm" type="submit" variant="secondary">Filter</Button>
          </form>

          {audit.isLoading ? (
            <LoadingState />
          ) : audit.isError ? (
            <ErrorState onRetry={() => void audit.refetch()} />
          ) : (audit.data?.data.length ?? 0) === 0 ? (
            <EmptyState title="No audit entries" description="Administrative actions will be recorded here." icon={History} />
          ) : (
            <>
              <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-arena-850/60">
                <Table>
                  <THead>
                    <TR>
                      <TH>Action</TH>
                      <TH>Actor</TH>
                      <TH>Subject</TH>
                      <TH>Details</TH>
                      <TH>When</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {audit.data?.data.map((log) => (
                      <TR key={log.id}>
                        <TD>
                          <code className="rounded bg-white/[0.04] px-1.5 py-0.5 text-[11px] font-semibold text-volt-200">{log.action}</code>
                        </TD>
                        <TD>
                          <div className="flex items-center gap-2">
                            <Avatar name={log.user?.name ?? 'System'} size="xs" />
                            <span className="text-xs text-slate-300">{log.user?.name ?? 'System'}</span>
                          </div>
                        </TD>
                        <TD className="text-xs text-slate-400">
                          {log.subject_type ? `${log.subject_type.split('\\').pop()} #${log.subject_id ?? ''}` : '—'}
                        </TD>
                        <TD className="max-w-xs text-[11px] text-slate-500">
                          {log.meta ? (
                            <details>
                              <summary className="cursor-pointer text-slate-400">View meta</summary>
                              <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap break-all rounded bg-black/30 p-1.5 text-[10px]">
                                {JSON.stringify(log.meta, null, 2)}
                              </pre>
                            </details>
                          ) : (
                            '—'
                          )}
                        </TD>
                        <TD className="whitespace-nowrap text-xs text-slate-500">{formatDateTime(log.created_at)}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </div>
              <Pagination meta={audit.data?.meta} onPageChange={setAuditPage} />
            </>
          )}
        </div>
      )}

      {tab === 'activity' && (
        <div className="space-y-4">
          <Select
            className="max-w-56"
            value={type}
            onChange={(event) => {
              setType(event.target.value);
              setActivityPage(1);
            }}
          >
            <option value="">All activity types</option>
            {[
              'user.registered',
              'user.login',
              'team.created',
              'team.invitation.sent',
              'tournament.created',
              'registration.created',
              'registration.approved',
              'match.completed',
              'result.submitted',
              'dispute.created',
              'payment.paid',
              'sponsor.application.submitted',
            ].map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </Select>

          {activity.isLoading ? (
            <LoadingState />
          ) : activity.isError ? (
            <ErrorState onRetry={() => void activity.refetch()} />
          ) : (activity.data?.data.length ?? 0) === 0 ? (
            <EmptyState title="No activity" description="Platform events will stream into this feed." icon={Activity} />
          ) : (
            <>
              <div className="space-y-2">
                {activity.data?.data.map((log) => (
                  <div key={log.id} className="flex items-start gap-3 rounded-xl border border-white/[0.06] bg-arena-850/60 p-3">
                    <Avatar name={log.user?.name ?? 'System'} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="violet">{labelize(log.type.replaceAll('.', ' '))}</Badge>
                        <span className="text-[11px] text-slate-500">{log.user?.name ?? 'System'}</span>
                        <span className="text-[11px] text-slate-600">· {formatDateTime(log.created_at)}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-300">{log.description ?? log.type}</p>
                      {log.meta && (
                        <details className="mt-1">
                          <summary className="cursor-pointer text-[10px] text-slate-500">Meta</summary>
                          <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap break-all rounded bg-black/30 p-1.5 text-[10px] text-slate-400">
                            {JSON.stringify(log.meta, null, 2)}
                          </pre>
                        </details>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <Pagination meta={activity.data?.meta} onPageChange={setActivityPage} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
