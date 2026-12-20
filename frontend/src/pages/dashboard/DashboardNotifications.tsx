import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Bell, CheckCheck, Inbox, Settings2, Trash2 } from 'lucide-react';
import { apiDelete, apiGet, apiPage, apiPost, apiPut, errorMessage } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useRealtimeChannels } from '@/hooks/useRealtimeChannels';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs } from '@/components/ui/tabs';
import { EmptyState, ErrorState, LoadingState, PageHeader, Pagination } from '@/components/ui/blocks';
import type { NotificationItem, NotificationPreference } from '@/types';

const defaultEvents = [
  'registration.received',
  'registration.approved',
  'registration.rejected',
  'match.scheduled',
  'result.submitted',
  'result.verified',
  'result.rejected',
  'dispute.created',
  'dispute.escalated',
  'dispute.resolved',
  'team.invitation',
  'team.application',
  'tournament.announcement',
  'tournament.completed',
  'payment.updated',
];

export function DashboardNotifications() {
  const { user } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('inbox');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);

  const notifications = useQuery({
    queryKey: ['notifications', { unreadOnly, page }],
    queryFn: () => apiPage<NotificationItem>('/notifications', { params: { unread: unreadOnly ? 1 : undefined, page } }),
  });

  const preferences = useQuery({
    queryKey: ['notifications', 'preferences'],
    queryFn: () => apiGet<NotificationPreference[]>('/notifications/preferences'),
  });

  const [draft, setDraft] = useState<NotificationPreference[]>([]);

  useEffect(() => {
    if (!preferences.data) return;
    const map = new Map(preferences.data.map((preference) => [preference.event, preference]));
    setDraft(
      defaultEvents.map((event) => map.get(event) ?? { event, in_app: true, email: true, sms: false }),
    );
  }, [preferences.data]);

  useRealtimeChannels(
    user ? [`private-App.Models.User.${user.id}`] : [],
    ['user.alert'],
    () => void notifications.refetch(),
  );

  const markRead = useMutation({
    mutationFn: (id: string) => apiPost(`/notifications/${id}/read`),
    onSuccess: () => void notifications.refetch(),
    onError: (error) => toast.error('Could not mark as read', errorMessage(error)),
  });

  const markAll = useMutation({
    mutationFn: () => apiPost('/notifications/read-all'),
    onSuccess: () => {
      toast.success('All notifications marked as read');
      void notifications.refetch();
    },
    onError: (error) => toast.error('Could not update notifications', errorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiDelete(`/notifications/${id}`),
    onSuccess: () => void notifications.refetch(),
    onError: (error) => toast.error('Could not delete notification', errorMessage(error)),
  });

  const savePreferences = useMutation({
    mutationFn: () => apiPut('/notifications/preferences', { preferences: draft }),
    onSuccess: () => {
      toast.success('Preferences saved');
      void preferences.refetch();
    },
    onError: (error) => toast.error('Could not save preferences', errorMessage(error)),
  });

  const toggle = (event: string, channel: 'in_app' | 'email' | 'sms') => {
    setDraft((current) =>
      current.map((preference) =>
        preference.event === event ? { ...preference, [channel]: !preference[channel] } : preference,
      ),
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Account"
        title="Notifications"
        description="Match updates, tournament news, team activity, and payment alerts."
        actions={
          tab === 'inbox' ? (
            <>
              <Button size="sm" variant="secondary" onClick={() => setUnreadOnly((value) => !value)}>
                {unreadOnly ? 'Show all' : 'Unread only'}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => markAll.mutate()} loading={markAll.isPending}>
                <CheckCheck className="h-4 w-4" />
                Mark all read
              </Button>
            </>
          ) : undefined
        }
      />

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: 'inbox', label: 'Inbox' },
          { id: 'preferences', label: 'Preferences' },
        ]}
      />

      {tab === 'inbox' ? (
        notifications.isLoading ? (
          <LoadingState />
        ) : notifications.isError ? (
          <ErrorState onRetry={() => void notifications.refetch()} />
        ) : (notifications.data?.data.length ?? 0) === 0 ? (
          <EmptyState
            title="Inbox clear"
            description="Match and tournament notifications will land here."
            icon={Inbox}
          />
        ) : (
          <>
            <div className="space-y-2">
              {notifications.data?.data.map((notification) => {
                const unread = !notification.read_at;
                return (
                  <div
                    key={notification.id}
                    className={`rounded-xl border p-4 ${unread ? 'border-volt-500/25 bg-volt-500/[0.05]' : 'border-white/[0.06] bg-arena-850/60'}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-white">{notification.data.title ?? 'Notification'}</p>
                          {unread && <Badge tone="violet">New</Badge>}
                        </div>
                        <p className="mt-1 text-sm text-slate-400">{notification.data.body}</p>
                        <p className="mt-1 text-[11px] text-slate-600">{timeAgo(notification.created_at)}</p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        {notification.data.action_url && (
                          <a
                            href={notification.data.action_url}
                            className="rounded-lg px-2 py-1 text-xs font-semibold text-volt-300 hover:text-volt-200"
                          >
                            Open
                          </a>
                        )}
                        {unread && (
                          <Button size="sm" variant="ghost" onClick={() => markRead.mutate(notification.id)} aria-label="Mark read">
                            <Bell className="h-4 w-4" />
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" onClick={() => remove.mutate(notification.id)} aria-label="Delete">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <Pagination meta={notifications.data?.meta} onPageChange={setPage} />
          </>
        )
      ) : (
        <div className="rounded-2xl border border-white/[0.06] bg-arena-850/60 p-5">
          <div className="flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-volt-300" />
            <p className="font-display text-sm font-bold text-white">Channel preferences</p>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Choose how ARENA X reaches you for each event. In-app notifications are always recommended.
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/5 text-left text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-4">Event</th>
                  <th className="px-2 py-2 text-center">In-app</th>
                  <th className="px-2 py-2 text-center">Email</th>
                  <th className="px-2 py-2 text-center">SMS</th>
                </tr>
              </thead>
              <tbody>
                {draft.map((preference) => (
                  <tr key={preference.event} className="border-b border-white/[0.04]">
                    <td className="py-2 pr-4 text-slate-300">{preference.event}</td>
                    {(['in_app', 'email', 'sms'] as const).map((channel) => (
                      <td key={channel} className="px-2 py-2 text-center">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-white/20 accent-volt-600"
                          checked={preference[channel]}
                          onChange={() => toggle(preference.event, channel)}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Button className="mt-4" size="sm" loading={savePreferences.isPending} onClick={() => savePreferences.mutate()}>
            Save preferences
          </Button>
        </div>
      )}
    </div>
  );
}
