import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Search, Shield, UserCog } from 'lucide-react';
import { apiGet, apiPage, apiPut, errorMessage } from '@/lib/api';
import { formatDate, labelize } from '@/lib/format';
import { useToast } from '@/contexts/ToastContext';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { EmptyState, ErrorState, LoadingState, PageHeader, Pagination } from '@/components/ui/blocks';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import type { User } from '@/types';

const roles = ['super_admin', 'admin', 'organizer', 'referee', 'team_owner', 'player', 'spectator', 'sponsor'];
const statuses = ['active', 'suspended', 'banned', 'inactive'];

export function AdminUsers() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<User | null>(null);

  const users = useQuery({
    queryKey: ['admin', 'users', { query, role, status, page }],
    queryFn: () =>
      apiPage<User>('/admin/users', {
        params: { q: query || undefined, role: role || undefined, status: status || undefined, page },
      }),
  });

  const detail = useQuery({
    queryKey: ['admin', 'users', selected?.id],
    queryFn: () => apiGet<User>(`/admin/users/${selected?.id}`),
    enabled: Boolean(selected),
  });

  const [draftStatus, setDraftStatus] = useState('active');
  const [draftRoles, setDraftRoles] = useState<string[]>([]);
  const [reason, setReason] = useState('');

  const openUser = (user: User) => {
    setSelected(user);
    setDraftStatus(user.status ?? 'active');
    setDraftRoles(user.roles ?? []);
    setReason('');
  };

  const save = useMutation({
    mutationFn: () =>
      apiPut(`/admin/users/${selected?.id}`, {
        status: draftStatus,
        suspension_reason: draftStatus === 'suspended' ? reason : null,
        roles: draftRoles,
      }),
    onSuccess: () => {
      toast.success('User updated');
      setSelected(null);
      void users.refetch();
    },
    onError: (error) => toast.error('Could not update user', errorMessage(error)),
  });

  const current = detail.data ?? selected;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Moderation"
        title="Users"
        description="Search accounts, change roles, and enforce platform access rules."
      />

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
          <Input className="pl-9" placeholder="Search name, username, or email" value={q} onChange={(event) => setQ(event.target.value)} />
        </div>
        <Select className="max-w-44" value={role} onChange={(event) => { setRole(event.target.value); setPage(1); }}>
          <option value="">All roles</option>
          {roles.map((item) => (
            <option key={item} value={item}>{labelize(item)}</option>
          ))}
        </Select>
        <Select className="max-w-40" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {statuses.map((item) => (
            <option key={item} value={item}>{labelize(item)}</option>
          ))}
        </Select>
        <Button size="sm" type="submit" variant="secondary">Search</Button>
      </form>

      {users.isLoading ? (
        <LoadingState />
      ) : users.isError ? (
        <ErrorState onRetry={() => void users.refetch()} />
      ) : (users.data?.data.length ?? 0) === 0 ? (
        <EmptyState title="No users found" description="Try a different search or filter." icon={UserCog} />
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-arena-850/60">
            <Table>
              <THead>
                <TR>
                  <TH>Account</TH>
                  <TH>Roles</TH>
                  <TH>Status</TH>
                  <TH>Joined</TH>
                  <TH className="text-right">Manage</TH>
                </TR>
              </THead>
              <TBody>
                {users.data?.data.map((user) => (
                  <TR key={user.id}>
                    <TD>
                      <div className="flex items-center gap-2.5">
                        <Avatar name={user.name} src={user.avatar_url ?? user.profile?.avatar_url ?? undefined} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">{user.name}</p>
                          <p className="truncate text-[11px] text-slate-500">@{user.username} · {user.email}</p>
                        </div>
                      </div>
                    </TD>
                    <TD>
                      <div className="flex flex-wrap gap-1">
                        {(user.roles ?? []).slice(0, 3).map((item) => (
                          <Badge key={item} tone={item.includes('admin') ? 'violet' : 'slate'}>{labelize(item)}</Badge>
                        ))}
                      </div>
                    </TD>
                    <TD><Badge status={user.status ?? 'active'} dot /></TD>
                    <TD className="text-xs text-slate-400">{formatDate(user.created_at)}</TD>
                    <TD className="text-right">
                      <Button size="sm" variant="ghost" onClick={() => openUser(user)}>Manage</Button>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
          <Pagination meta={users.data?.meta} onPageChange={setPage} />
        </>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={current ? `Manage ${current.name}` : 'Manage user'}
        description={current ? `@${current.username} · ${current.email ?? ''}` : undefined}
        footer={
          <>
            <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>Cancel</Button>
            <Button size="sm" loading={save.isPending} onClick={() => save.mutate()}>Save changes</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="admin-status">Account status</Label>
            <Select id="admin-status" value={draftStatus} onChange={(event) => setDraftStatus(event.target.value)}>
              {statuses.map((item) => (
                <option key={item} value={item}>{labelize(item)}</option>
              ))}
            </Select>
          </div>

          {draftStatus === 'suspended' && (
            <div>
              <Label htmlFor="admin-reason">Suspension reason</Label>
              <Input id="admin-reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Visible to the account owner" />
            </div>
          )}

          <div>
            <Label>Roles</Label>
            <div className="mt-1 grid grid-cols-2 gap-2">
              {roles.map((item) => {
                const checked = draftRoles.includes(item);
                return (
                  <label
                    key={item}
                    className="flex items-center gap-2 rounded-lg border border-white/[0.06] px-2.5 py-2 text-xs text-slate-300"
                  >
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 accent-volt-600"
                      checked={checked}
                      onChange={() =>
                        setDraftRoles((current) =>
                          current.includes(item) ? current.filter((roleName) => roleName !== item) : [...current, item],
                        )
                      }
                    />
                    {labelize(item)}
                  </label>
                );
              })}
            </div>
            <p className="mt-1.5 flex items-center gap-1 text-[11px] text-slate-500">
              <Shield className="h-3 w-3" />
              Only super administrators can change roles.
            </p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
