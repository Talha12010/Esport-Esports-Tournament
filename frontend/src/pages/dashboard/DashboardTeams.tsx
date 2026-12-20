import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Check, Crown, Lock, Mail, Plus, Shield, Trash2, Unlock, UserMinus, Users } from 'lucide-react';
import { apiDelete, apiGet, apiPage, apiPatch, apiPost, errorMessage } from '@/lib/api';
import { formatDate, labelize } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { EntityLogo } from '@/components/common/Entity';
import { EmptyState, PageHeader } from '@/components/ui/blocks';
import { memberName } from '@/lib/entities';
import type { Game, Team, TeamApplication, TeamInvitation } from '@/types';

export function DashboardTeams() {
  const { user } = useAuth();
  const toast = useToast();
  const [createOpen, setCreateOpen] = useState(false);
  const [manageId, setManageId] = useState<number | null>(null);

  const teams = useQuery({
    queryKey: ['teams', 'mine'],
    queryFn: () => apiGet<Team[]>('/teams/mine'),
  });

  const invitations = useQuery({
    queryKey: ['team-invitations'],
    queryFn: () => apiGet<TeamInvitation[]>('/team-invitations'),
  });

  const games = useQuery({
    queryKey: ['games', 'all'],
    queryFn: () => apiPage<Game>('/games'),
    enabled: createOpen,
  });

  const [form, setForm] = useState({ name: '', game_id: '', region: '', country: '', description: '' });

  const createTeam = useMutation({
    mutationFn: () =>
      apiPost<Team>('/teams', {
        name: form.name,
        game_id: Number(form.game_id),
        region: form.region || undefined,
        country: form.country || undefined,
        description: form.description || undefined,
      }),
    onSuccess: () => {
      toast.success('Team created');
      setCreateOpen(false);
      setForm({ name: '', game_id: '', region: '', country: '', description: '' });
      void teams.refetch();
    },
    onError: (error) => toast.error('Could not create team', errorMessage(error)),
  });

  const respond = useMutation({
    mutationFn: ({ id, accept }: { id: number; accept: boolean }) =>
      apiPost(`/team-invitations/${id}/respond`, { accept }),
    onSuccess: (_data, variables) => {
      toast.success(variables.accept ? 'Invitation accepted' : 'Invitation declined');
      void invitations.refetch();
      void teams.refetch();
    },
    onError: (error) => toast.error('Could not respond', errorMessage(error)),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Teams"
        title="My teams"
        description="Create a team, manage your roster, and respond to invitations."
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Create team
          </Button>
        }
      />

      {(invitations.data?.length ?? 0) > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Pending invitations</CardTitle>
            <Mail className="h-4 w-4 text-volt-300" />
          </CardHeader>
          <CardContent className="space-y-2">
            {invitations.data?.map((invitation) => (
              <div key={invitation.id} className="flex flex-col gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <EntityLogo src={invitation.team?.logo_url} name={invitation.team?.name} size="sm" rounded="full" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{invitation.team?.name ?? 'Team'}</p>
                    <p className="text-[11px] text-slate-500">
                      {invitation.inviter?.name ?? 'Captain'} · {invitation.team?.game?.name ?? 'Game'}
                      {invitation.message ? ` · ${invitation.message}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => respond.mutate({ id: invitation.id, accept: true })}>
                    <Check className="h-4 w-4" />
                    Accept
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => respond.mutate({ id: invitation.id, accept: false })}>
                    Decline
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {teams.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-44 animate-pulse rounded-2xl bg-white/[0.04]" />
          ))}
        </div>
      ) : (teams.data?.length ?? 0) === 0 ? (
        <EmptyState
          title="No teams yet"
          description="Create a team to compete in team-based tournaments, or wait for an invitation."
          icon={Users}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {teams.data?.map((team) => {
            const isManager = team.owner?.id === user?.id || team.captain?.id === user?.id;
            return (
              <Card key={team.id}>
                <CardContent className="p-5">
                  <div className="flex items-start gap-3">
                    <EntityLogo src={team.logo_url} name={team.name} size="md" rounded="full" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-display text-base font-bold text-white">{team.name}</p>
                        <Badge tone={team.roster_locked ? 'amber' : 'green'}>
                          {team.roster_locked ? 'Roster locked' : 'Active'}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500">
                        {team.game?.name ?? 'Multi-game'} · {team.region ?? team.country ?? 'Global'}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {team.members_count ?? team.members?.length ?? 0} members · Created {formatDate(team.created_at)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {(team.members ?? []).slice(0, 5).map((member) => (
                      <span key={member.id} className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[11px] text-slate-300">
                        {memberName(member)}
                        {member.user?.id === team.captain?.id && ' ★'}
                      </span>
                    ))}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/5 pt-3">
                    <span className="text-[11px] text-slate-500">
                      Captain: {team.captain?.name ?? '—'}
                    </span>
                    <div className="flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => setManageId(team.id)}>
                        Manage
                      </Button>
                      {isManager && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            apiPost(`/teams/${team.id}/roster-lock`, { locked: !team.roster_locked })
                              .then(() => {
                                toast.success(team.roster_locked ? 'Roster unlocked' : 'Roster locked');
                                void teams.refetch();
                              })
                              .catch((error) => toast.error('Could not update roster', errorMessage(error)))
                          }
                        >
                          {team.roster_locked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create a team"
        description="Pick the game your team competes in. You can invite players after creation."
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="team-game">Game</Label>
            <Select id="team-game" value={form.game_id} onChange={(event) => setForm({ ...form, game_id: event.target.value })}>
              <option value="">Select a game</option>
              {games.data?.data.map((game) => (
                <option key={game.id} value={game.id}>
                  {game.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="team-name">Team name</Label>
            <Input id="team-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="team-region">Region</Label>
              <Input id="team-region" value={form.region} onChange={(event) => setForm({ ...form, region: event.target.value })} />
            </div>
            <div>
              <Label htmlFor="team-country">Country</Label>
              <Input id="team-country" value={form.country} onChange={(event) => setForm({ ...form, country: event.target.value })} />
            </div>
          </div>
          <div>
            <Label htmlFor="team-desc">Description</Label>
            <Textarea id="team-desc" rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </div>
          <Button
            className="w-full"
            disabled={!form.name.trim() || !form.game_id}
            loading={createTeam.isPending}
            onClick={() => createTeam.mutate()}
          >
            Create team
          </Button>
        </div>
      </Modal>

      <TeamManageModal teamId={manageId} open={Boolean(manageId)} onClose={() => setManageId(null)} />
    </div>
  );
}

function TeamManageModal({ teamId, open, onClose }: { teamId: number | null; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [inviteMessage, setInviteMessage] = useState('');

  const team = useQuery({
    queryKey: ['team', teamId],
    queryFn: () => apiGet<Team>(`/teams/${teamId}`),
    enabled: open && Boolean(teamId),
  });

  const applications = useQuery({
    queryKey: ['team', teamId, 'applications'],
    queryFn: () => apiGet<TeamApplication[]>(`/teams/${teamId}/applications`),
    enabled: open && Boolean(teamId),
  });

  useEffect(() => {
    if (!open) {
      setEmail('');
      setInviteMessage('');
    }
  }, [open]);

  const refresh = () => {
    void team.refetch();
    void applications.refetch();
  };

  const invite = useMutation({
    mutationFn: () => apiPost(`/teams/${teamId}/invite`, { email, message: inviteMessage || undefined }),
    onSuccess: () => {
      toast.success('Invitation sent');
      setEmail('');
      setInviteMessage('');
    },
    onError: (error) => toast.error('Could not invite player', errorMessage(error)),
  });

  const review = useMutation({
    mutationFn: ({ id, approve }: { id: number; approve: boolean }) =>
      apiPatch(`/team-applications/${id}`, { approve }),
    onSuccess: (_data, variables) => {
      toast.success(variables.approve ? 'Application approved' : 'Application rejected');
      refresh();
    },
    onError: (error) => toast.error('Could not review application', errorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: (userId: number) => apiDelete(`/teams/${teamId}/members/${userId}`),
    onSuccess: () => {
      toast.success('Member removed');
      refresh();
    },
    onError: (error) => toast.error('Could not remove member', errorMessage(error)),
  });

  const detail = team.data;

  return (
    <Modal open={open} onClose={onClose} title={detail?.name ?? 'Team'} description={detail?.game?.name ?? 'Manage roster'} className="max-w-2xl">
      {!detail ? (
        <p className="text-sm text-slate-500">Loading team…</p>
      ) : (
        <div className="space-y-5">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Roster</p>
            <div className="mt-2 space-y-2">
              {(detail.members ?? []).map((member) => (
                <div key={member.id} className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {memberName(member)}
                      {member.user?.id === detail.captain?.id && (
                        <Crown className="ml-1.5 inline h-3.5 w-3.5 text-amber-300" />
                      )}
                    </p>
                    <p className="text-[11px] text-slate-500">{labelize(member.role)} · {member.position ?? 'Player'}</p>
                  </div>
                  {member.user?.id !== detail.owner?.id && member.user?.id !== detail.captain?.id && (
                    <Button size="sm" variant="ghost" onClick={() => member.user?.id && remove.mutate(member.user.id)}>
                      <UserMinus className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Invite a player</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto]">
              <Input type="email" placeholder="player@email.com" value={email} onChange={(event) => setEmail(event.target.value)} />
              <Button size="sm" disabled={!email.trim()} onClick={() => invite.mutate()} loading={invite.isPending}>
                <Mail className="h-4 w-4" />
                Invite
              </Button>
            </div>
            <Input className="mt-2" placeholder="Message (optional)" value={inviteMessage} onChange={(event) => setInviteMessage(event.target.value)} />
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Applications</p>
            <div className="mt-2 space-y-2">
              {(applications.data?.length ?? 0) === 0 ? (
                <p className="text-sm text-slate-500">No applications.</p>
              ) : (
                applications.data?.map((application) => (
                  <div key={application.id} className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">{application.user?.name ?? `User #${application.user_id}`}</p>
                      <p className="text-[11px] text-slate-500">{application.message ?? 'Wants to join'} · {labelize(application.status)}</p>
                    </div>
                    {application.status === 'pending' && (
                      <div className="flex gap-1">
                        <Button size="sm" onClick={() => review.mutate({ id: application.id, approve: true })}>
                          <Check className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => review.mutate({ id: application.id, approve: false })}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <p className="text-[11px] text-slate-500">
            Team owner: {detail.owner?.name ?? '—'} · Captain: {detail.captain?.name ?? '—'} · Status: {labelize(detail.status ?? 'active')}
            {detail.roster_locked && <span className="ml-2 inline-flex items-center gap-1 text-amber-300"><Lock className="h-3 w-3" /> roster locked</span>}
          </p>
        </div>
      )}
    </Modal>
  );
}
