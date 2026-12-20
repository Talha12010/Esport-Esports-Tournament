import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarClock,
  ClipboardCheck,
  Copy,
  Download,
  ExternalLink,
  Flag,
  Handshake,
  Plus,
  Radio,
  Settings,
  Share2,
  Swords,
  Trash2,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import {
  apiDelete,
  apiGet,
  apiPage,
  apiPatch,
  apiPost,
  apiPut,
  downloadFile,
  errorMessage,
} from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatCurrency, formatDate, formatDateTime, labelize } from '@/lib/format';
import { participantName } from '@/lib/entities';
import { useToast } from '@/contexts/ToastContext';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { Tabs } from '@/components/ui/tabs';
import { EmptyState, ErrorState, LoadingState, PageHeader, Pagination, StatCard } from '@/components/ui/blocks';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { BracketView } from '@/components/tournament/BracketView';
import { MatchConsole } from '@/components/match/MatchConsole';
import type {
  Announcement,
  Bracket,
  BroadcastOverlay,
  GameMatch,
  PrizePayout,
  Registration,
  Sponsor,
  SponsorshipApplication,
  SponsorshipPackage,
  Stream,
  Tournament,
} from '@/types';

interface TournamentShowPayload {
  tournament: Tournament;
  can_manage: boolean;
  standings: unknown[];
}

interface Analytics {
  registrations_total: number;
  registrations_pending: number;
  registrations_approved: number;
  registrations_waitlisted: number;
  participants: number;
  matches_total: number;
  matches_completed: number;
  matches_live: number;
  disputes_open: number;
  entry_revenue: number;
  prize_pool: number;
  capacity: number;
  fill_rate: number;
  registrations_by_status: Record<string, number>;
}

const tabs = [
  { id: 'overview', label: 'Overview' },
  { id: 'registrations', label: 'Registrations' },
  { id: 'matches', label: 'Matches' },
  { id: 'bracket', label: 'Bracket' },
  { id: 'announcements', label: 'Announcements' },
  { id: 'broadcast', label: 'Broadcast' },
  { id: 'sponsors', label: 'Sponsors' },
  { id: 'finance', label: 'Finance' },
  { id: 'settings', label: 'Settings' },
];

function toInput(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (num: number) => String(num).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function OrganizerTournamentManage() {
  const { id = '' } = useParams();
  const [tab, setTab] = useState('overview');

  const show = useQuery({
    queryKey: ['tournament', id, 'manage'],
    queryFn: () => apiGet<TournamentShowPayload>(`/tournaments/${id}`),
  });

  const tournament = show.data?.tournament;
  const tournamentId = tournament?.id;

  const analytics = useQuery({
    queryKey: ['tournament', tournamentId, 'analytics'],
    queryFn: () => apiGet<Analytics>(`/tournaments/${tournamentId}/analytics`),
    enabled: Boolean(tournamentId) && tab === 'overview',
  });

  if (show.isLoading) {
    return <LoadingState label="Loading tournament…" />;
  }

  if (show.isError || !tournament) {
    return <ErrorState message="Tournament not found or you cannot manage it." onRetry={() => void show.refetch()} />;
  }

  return (
    <div className="space-y-6">
      <Link to="/dashboard/organizer" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
        <ArrowLeft className="h-4 w-4" />
        Organizer hub
      </Link>

      <PageHeader
        eyebrow={labelize(tournament.status)}
        title={tournament.title}
        description={`${tournament.game?.name ?? 'Multi-game'} · ${tournament.format ? labelize(tournament.format) : 'Custom format'} · ${formatDate(tournament.starts_at)}`}
        actions={
          <>
            <Link to={`/tournaments/${tournament.slug}`} className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}>
              <ExternalLink className="h-4 w-4" />
              Public page
            </Link>
            <Link to={`/scoreboard/tournament/${tournament.id}`} className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}>
              <Radio className="h-4 w-4" />
              Scoreboard
            </Link>
          </>
        }
      />

      <Tabs value={tab} onChange={setTab} items={tabs} />

      {tab === 'overview' && (
        <div className="space-y-4">
          {analytics.isLoading ? (
            <LoadingState />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Participants" value={analytics.data?.participants ?? 0} hint={`${analytics.data?.fill_rate ?? 0}% of ${analytics.data?.capacity ?? 0}`} icon={Users} />
              <StatCard label="Pending review" value={analytics.data?.registrations_pending ?? 0} hint={`${analytics.data?.registrations_total ?? 0} registrations`} icon={ClipboardCheck} />
              <StatCard label="Matches" value={analytics.data?.matches_total ?? 0} hint={`${analytics.data?.matches_completed ?? 0} completed`} icon={Swords} />
              <StatCard label="Entry revenue" value={formatCurrency(analytics.data?.entry_revenue ?? 0, tournament.currency ?? 'USD')} hint={`Prize pool ${formatCurrency(analytics.data?.prize_pool ?? 0, tournament.currency ?? 'USD')}`} icon={Wallet} />
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Event details</CardTitle>
                <Trophy className="h-4 w-4 text-volt-300" />
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-slate-300">
                <p><span className="text-slate-500">Status:</span> <Badge status={tournament.status} /></p>
                <p><span className="text-slate-500">Registration:</span> {formatDateTime(tournament.registration_starts_at)} → {formatDateTime(tournament.registration_ends_at)}</p>
                <p><span className="text-slate-500">Event:</span> {formatDateTime(tournament.starts_at)} → {formatDateTime(tournament.ends_at)}</p>
                <p><span className="text-slate-500">Entry fee:</span> {formatCurrency(tournament.entry_fee, tournament.currency)}</p>
                <p><span className="text-slate-500">Prize pool:</span> {formatCurrency(tournament.prize_pool, tournament.currency)}</p>
                <p><span className="text-slate-500">Capacity:</span> {tournament.max_participants ?? '—'} participants</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Publish</CardTitle>
                <Flag className="h-4 w-4 text-neon-400" />
              </CardHeader>
              <CardContent>
                <PublishControls tournament={tournament} onDone={() => void show.refetch()} />
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {tab === 'registrations' && tournamentId && (
        <RegistrationsTab tournamentId={tournamentId} />
      )}

      {tab === 'matches' && tournamentId && <MatchesTab tournamentId={tournamentId} />}

      {tab === 'bracket' && tournamentId && (
        <BracketTab tournamentId={tournamentId} format={tournament.format} />
      )}

      {tab === 'announcements' && tournamentId && <AnnouncementsTab tournamentId={tournamentId} />}

      {tab === 'broadcast' && tournamentId && <BroadcastTab tournamentId={tournamentId} />}

      {tab === 'sponsors' && tournamentId && (
        <SponsorsTab tournamentId={tournamentId} tournament={tournament} onChanged={() => void show.refetch()} />
      )}

      {tab === 'finance' && tournamentId && (
        <FinanceTab tournamentId={tournamentId} currency={tournament.currency ?? 'USD'} />
      )}

      {tab === 'settings' && (
        <SettingsTab tournament={tournament} onSaved={() => void show.refetch()} />
      )}
    </div>
  );
}

function PublishControls({ tournament, onDone }: { tournament: Tournament; onDone: () => void }) {
  const toast = useToast();
  const [status, setStatus] = useState('registration_open');

  const publish = useMutation({
    mutationFn: () => apiPost(`/tournaments/${tournament.id}/publish`, { status }),
    onSuccess: () => {
      toast.success('Publication updated');
      onDone();
    },
    onError: (error) => toast.error('Could not publish', errorMessage(error)),
  });

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">
        Draft and private events are hidden from the public directory. Registration open events accept new entrants.
      </p>
      <Select value={status} onChange={(event) => setStatus(event.target.value)}>
        <option value="published">Published</option>
        <option value="registration_open">Registration open</option>
        <option value="private">Private</option>
      </Select>
      <Button size="sm" loading={publish.isPending} onClick={() => publish.mutate()}>
        Update publication
      </Button>
    </div>
  );
}

function RegistrationsTab({ tournamentId }: { tournamentId: number }) {
  const toast = useToast();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [seeds, setSeeds] = useState<Record<number, string>>({});

  const registrations = useQuery({
    queryKey: ['tournament', tournamentId, 'registrations', { status, page }],
    queryFn: () => apiPage<Registration>(`/tournaments/${tournamentId}/registrations`, { params: { status: status || undefined, page } }),
  });

  const refresh = () => void registrations.refetch();

  const action = useMutation({
    mutationFn: ({ url, payload }: { url: string; payload?: unknown }) => apiPost(url, payload),
    onSuccess: () => {
      toast.success('Registration updated');
      refresh();
    },
    onError: (error) => toast.error('Could not update registration', errorMessage(error)),
  });

  const saveSeed = useMutation({
    mutationFn: (registrationId: number) =>
      apiPatch(`/registrations/${registrationId}/seed`, { seed: Number(seeds[registrationId]) }),
    onSuccess: () => {
      toast.success('Seed saved');
      refresh();
    },
    onError: (error) => toast.error('Could not save seed', errorMessage(error)),
  });

  const lock = useMutation({
    mutationFn: () => apiPost(`/tournaments/${tournamentId}/registrations/lock`),
    onSuccess: () => {
      toast.success('Registration closed');
      refresh();
    },
    onError: (error) => toast.error('Could not close registration', errorMessage(error)),
  });

  const [exporting, setExporting] = useState(false);

  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadFile(
        `/tournaments/${tournamentId}/export/participants`,
        `tournament-${tournamentId}-participants.csv`,
      );
      toast.success('Export ready', 'Participant list downloaded as CSV.');
    } catch (error) {
      toast.error('Export failed', errorMessage(error));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Select className="max-w-48" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {['pending', 'approved', 'rejected', 'waitlisted', 'withdrawn', 'correction_requested'].map((value) => (
            <option key={value} value={value}>{labelize(value)}</option>
          ))}
        </Select>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={exportCsv} disabled={exporting}>
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
          <Button size="sm" variant="secondary" onClick={() => lock.mutate()} loading={lock.isPending}>
            Close registration
          </Button>
        </div>
      </div>

      {registrations.isLoading ? (
        <LoadingState />
      ) : registrations.isError ? (
        <ErrorState onRetry={refresh} />
      ) : (registrations.data?.data.length ?? 0) === 0 ? (
        <EmptyState title="No registrations" description="Entrants will appear here when they register." />
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-arena-850/60">
            <Table>
              <THead>
                <TR>
                  <TH>Entrant</TH>
                  <TH>Status</TH>
                  <TH>Payment</TH>
                  <TH>Seed</TH>
                  <TH>Registered</TH>
                  <TH className="text-right">Actions</TH>
                </TR>
              </THead>
              <TBody>
                {registrations.data?.data.map((registration) => (
                  <TR key={registration.id}>
                    <TD>
                      <p className="font-semibold text-white">{registration.team?.name ?? registration.user?.name ?? `Entrant #${registration.id}`}</p>
                      <p className="text-[11px] text-slate-500">{registration.notes ?? ''}</p>
                    </TD>
                    <TD><Badge status={registration.status} dot /></TD>
                    <TD><Badge status={registration.payment_status ?? 'pending'} /></TD>
                    <TD>
                      <div className="flex items-center gap-1">
                        <Input
                          className="h-8 w-16"
                          type="number"
                          min={1}
                          value={seeds[registration.id] ?? String(registration.seed ?? '')}
                          onChange={(event) => setSeeds({ ...seeds, [registration.id]: event.target.value })}
                        />
                        <Button size="sm" variant="ghost" onClick={() => saveSeed.mutate(registration.id)}>Save</Button>
                      </div>
                    </TD>
                    <TD className="text-xs text-slate-400">{formatDate(registration.created_at)}</TD>
                    <TD className="text-right">
                      <div className="flex justify-end gap-1">
                        {registration.status === 'pending' && (
                          <>
                            <Button size="sm" onClick={() => action.mutate({ url: `/registrations/${registration.id}/approve` })}>Approve</Button>
                            <Button size="sm" variant="secondary" onClick={() => action.mutate({ url: `/registrations/${registration.id}/request-correction`, payload: { message: 'Please update your roster and resubmit.' } })}>Correct</Button>
                          </>
                        )}
                        {registration.status !== 'rejected' && registration.status !== 'withdrawn' && (
                          <Button size="sm" variant="ghost" onClick={() => action.mutate({ url: `/registrations/${registration.id}/reject`, payload: { reason: 'Rejected by organizer' } })}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
          <Pagination meta={registrations.data?.meta} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}

function MatchesTab({ tournamentId }: { tournamentId: number }) {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number | null>(null);

  const matches = useQuery({
    queryKey: ['tournament', tournamentId, 'matches', { status, page }],
    queryFn: () => apiPage<GameMatch>(`/tournaments/${tournamentId}/matches`, { params: { status: status || undefined, page } }),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Select className="max-w-48" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
          <option value="">All matches</option>
          {['scheduled', 'ready', 'live', 'pending_result', 'under_review', 'completed', 'disputed', 'cancelled'].map((value) => (
            <option key={value} value={value}>{labelize(value)}</option>
          ))}
        </Select>
      </div>

      {matches.isLoading ? (
        <LoadingState />
      ) : (matches.data?.data.length ?? 0) === 0 ? (
        <EmptyState title="No matches" description="Generate a bracket to create matches." icon={Swords} />
      ) : (
        <>
          <div className="space-y-2">
            {matches.data?.data.map((match) => (
              <button
                key={match.id}
                type="button"
                onClick={() => setSelected(match.id)}
                className="flex w-full flex-col gap-2 rounded-xl border border-white/[0.06] bg-arena-850/60 p-4 text-left transition hover:border-volt-500/30 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {match.label ?? `Round ${match.round}`} · {formatDateTime(match.scheduled_at)}
                  </p>
                  <p className="mt-1 truncate text-sm text-white">
                    {(match.participants ?? []).map((participant) => `${participant.name ?? participantName(participant.tournament_participant)} ${participant.score}`).join('  vs  ') || 'Participants TBD'}
                  </p>
                </div>
                <Badge status={match.status} dot />
              </button>
            ))}
          </div>
          <Pagination meta={matches.data?.meta} onPageChange={setPage} />
        </>
      )}

      <MatchConsole matchId={selected} open={Boolean(selected)} onClose={() => setSelected(null)} onChanged={() => void matches.refetch()} />
    </div>
  );
}

function BracketTab({ tournamentId, format }: { tournamentId: number; format?: string }) {
  const toast = useToast();
  const [force, setForce] = useState(false);

  const brackets = useQuery({
    queryKey: ['tournament', tournamentId, 'bracket'],
    queryFn: () => apiGet<Bracket[]>(`/tournaments/${tournamentId}/bracket`),
  });

  const generate = useMutation({
    mutationFn: () => apiPost(`/tournaments/${tournamentId}/generate-bracket`, { force }),
    onSuccess: () => {
      toast.success('Bracket generated');
      setForce(false);
      void brackets.refetch();
    },
    onError: (error) => toast.error('Could not generate bracket', errorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: (bracketId: number) => apiDelete(`/brackets/${bracketId}`),
    onSuccess: () => {
      toast.info('Bracket deleted');
      void brackets.refetch();
    },
    onError: (error) => toast.error('Could not delete bracket', errorMessage(error)),
  });

  const swiss = useMutation({
    mutationFn: () => apiPost(`/tournaments/${tournamentId}/next-swiss-round`),
    onSuccess: () => {
      toast.success('Swiss round generated');
      void brackets.refetch();
    },
    onError: (error) => toast.error('Could not generate round', errorMessage(error)),
  });

  const playoffs = useMutation({
    mutationFn: () => apiPost(`/tournaments/${tournamentId}/group-playoffs`),
    onSuccess: () => {
      toast.success('Group playoffs generated');
      void brackets.refetch();
    },
    onError: (error) => toast.error('Could not generate playoffs', errorMessage(error)),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" loading={generate.isPending} onClick={() => generate.mutate()}>
          <Plus className="h-4 w-4" />
          Generate bracket
        </Button>
        {format === 'swiss' && (
          <Button size="sm" variant="secondary" onClick={() => swiss.mutate()} loading={swiss.isPending}>
            Next Swiss round
          </Button>
        )}
        {['group_stage', 'group_playoffs'].includes(format ?? '') && (
          <Button size="sm" variant="secondary" onClick={() => playoffs.mutate()} loading={playoffs.isPending}>
            Generate playoffs
          </Button>
        )}
        <label className="flex items-center gap-1.5 text-xs text-slate-400">
          <input type="checkbox" className="h-3.5 w-3.5 accent-volt-600" checked={force} onChange={(event) => setForce(event.target.checked)} />
          Force regenerate
        </label>
      </div>

      {brackets.isLoading ? (
        <LoadingState />
      ) : (brackets.data?.length ?? 0) === 0 ? (
        <EmptyState title="No bracket yet" description="Approve enough registrations, then generate a bracket." icon={Trophy} />
      ) : (
        brackets.data?.map((bracket) => (
          <div key={bracket.id} className="rounded-2xl border border-white/[0.06] bg-arena-850/60 p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <p className="font-display text-sm font-bold text-white">{labelize(bracket.format)}</p>
                <p className="text-[11px] text-slate-500">Generated {formatDateTime(bracket.generated_at)}</p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => remove.mutate(bracket.id)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            <BracketView brackets={[bracket]} />
          </div>
        ))
      )}
    </div>
  );
}

function AnnouncementsTab({ tournamentId }: { tournamentId: number }) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [notify, setNotify] = useState(true);

  const announcements = useQuery({
    queryKey: ['tournament', tournamentId, 'announcements'],
    queryFn: () => apiPage<Announcement>(`/tournaments/${tournamentId}/announcements`),
  });

  const create = useMutation({
    mutationFn: () => apiPost(`/tournaments/${tournamentId}/announcements`, { title, body, notify }),
    onSuccess: () => {
      toast.success('Announcement posted');
      setTitle('');
      setBody('');
      void announcements.refetch();
    },
    onError: (error) => toast.error('Could not post announcement', errorMessage(error)),
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="space-y-2">
        {announcements.isLoading ? (
          <LoadingState />
        ) : (announcements.data?.data.length ?? 0) === 0 ? (
          <EmptyState title="No announcements" description="Keep entrants informed about schedule changes and rules." />
        ) : (
          announcements.data?.data.map((announcement) => (
            <div key={announcement.id} className="rounded-xl border border-white/[0.06] bg-arena-850/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-white">{announcement.title}</p>
                <span className="text-[11px] text-slate-500">{formatDateTime(announcement.created_at)}</span>
              </div>
              <p className="mt-1 whitespace-pre-line text-sm text-slate-400">{announcement.body}</p>
              <p className="mt-1 text-[11px] text-slate-600">By {announcement.author?.name ?? 'Organizer'}</p>
            </div>
          ))
        )}
      </div>

      <div className="h-fit rounded-2xl border border-white/[0.06] bg-arena-850/60 p-5">
        <p className="font-display text-sm font-bold text-white">Post announcement</p>
        <div className="mt-3 space-y-3">
          <div>
            <Label htmlFor="ann-title">Title</Label>
            <Input id="ann-title" value={title} onChange={(event) => setTitle(event.target.value)} />
          </div>
          <div>
            <Label htmlFor="ann-body">Message</Label>
            <Textarea id="ann-body" rows={4} value={body} onChange={(event) => setBody(event.target.value)} />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-400">
            <input type="checkbox" className="h-4 w-4 accent-volt-600" checked={notify} onChange={(event) => setNotify(event.target.checked)} />
            Notify registered participants
          </label>
          <Button size="sm" disabled={!title.trim() || !body.trim()} loading={create.isPending} onClick={() => create.mutate()}>
            Post
          </Button>
        </div>
      </div>
    </div>
  );
}

function BroadcastTab({ tournamentId }: { tournamentId: number }) {
  const toast = useToast();
  const [streamForm, setStreamForm] = useState({ title: '', url: '', provider: 'twitch', status: 'scheduled' });
  const [overlayForm, setOverlayForm] = useState({ name: '', theme: 'dark', match_id: '' });

  const streams = useQuery({
    queryKey: ['streams', tournamentId],
    queryFn: () => apiPage<Stream>('/streams', { params: { tournament: tournamentId } }),
  });

  const overlays = useQuery({
    queryKey: ['overlays', tournamentId],
    queryFn: () => apiGet<BroadcastOverlay[]>('/broadcast-overlays', { params: { tournament_id: tournamentId } }),
  });

  const matches = useQuery({
    queryKey: ['tournament', tournamentId, 'matches', 'overlay'],
    queryFn: () => apiPage<GameMatch>(`/tournaments/${tournamentId}/matches`),
  });

  const createStream = useMutation({
    mutationFn: () => apiPost('/streams', { tournament_id: tournamentId, ...streamForm }),
    onSuccess: () => {
      toast.success('Stream added');
      setStreamForm({ title: '', url: '', provider: 'twitch', status: 'scheduled' });
      void streams.refetch();
    },
    onError: (error) => toast.error('Could not add stream', errorMessage(error)),
  });

  const deleteStream = useMutation({
    mutationFn: (streamId: number) => apiDelete(`/streams/${streamId}`),
    onSuccess: () => void streams.refetch(),
    onError: (error) => toast.error('Could not delete stream', errorMessage(error)),
  });

  const createOverlay = useMutation({
    mutationFn: () =>
      apiPost('/broadcast-overlays', {
        tournament_id: tournamentId,
        name: overlayForm.name,
        theme: overlayForm.theme,
        match_id: overlayForm.match_id ? Number(overlayForm.match_id) : null,
      }),
    onSuccess: () => {
      toast.success('Overlay created');
      setOverlayForm({ name: '', theme: 'dark', match_id: '' });
      void overlays.refetch();
    },
    onError: (error) => toast.error('Could not create overlay', errorMessage(error)),
  });

  const deleteOverlay = useMutation({
    mutationFn: (overlayId: number) => apiDelete(`/broadcast-overlays/${overlayId}`),
    onSuccess: () => void overlays.refetch(),
    onError: (error) => toast.error('Could not delete overlay', errorMessage(error)),
  });

  const copy = async (token: string) => {
    const url = `${window.location.origin}/overlay/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Overlay URL copied');
    } catch {
      toast.info('Overlay URL', url);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Streams</CardTitle>
            <Radio className="h-4 w-4 text-red-400" />
          </CardHeader>
          <CardContent className="space-y-2">
            {(streams.data?.data.length ?? 0) === 0 ? (
              <p className="text-sm text-slate-500">No streams configured.</p>
            ) : (
              streams.data?.data.map((stream) => (
                <div key={stream.id} className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{stream.title}</p>
                    <p className="text-[11px] text-slate-500">{stream.provider} · {labelize(stream.status)}</p>
                  </div>
                  <div className="flex gap-1">
                    <a href={stream.url} target="_blank" rel="noreferrer" className="rounded p-1.5 text-slate-400 hover:text-white">
                      <ExternalLink className="h-4 w-4" />
                    </a>
                    <Button size="sm" variant="ghost" onClick={() => deleteStream.mutate(stream.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Add stream</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <Input placeholder="Stream title" value={streamForm.title} onChange={(event) => setStreamForm({ ...streamForm, title: event.target.value })} />
            <Input placeholder="https://twitch.tv/…" value={streamForm.url} onChange={(event) => setStreamForm({ ...streamForm, url: event.target.value })} />
            <div className="grid gap-2 sm:grid-cols-2">
              <Select value={streamForm.provider} onChange={(event) => setStreamForm({ ...streamForm, provider: event.target.value })}>
                {['twitch', 'youtube', 'kick', 'custom'].map((provider) => (
                  <option key={provider} value={provider}>{provider}</option>
                ))}
              </Select>
              <Select value={streamForm.status} onChange={(event) => setStreamForm({ ...streamForm, status: event.target.value })}>
                <option value="scheduled">Scheduled</option>
                <option value="live">Live</option>
                <option value="ended">Ended</option>
              </Select>
            </div>
            <Button size="sm" disabled={!streamForm.title || !streamForm.url} loading={createStream.isPending} onClick={() => createStream.mutate()}>
              Add stream
            </Button>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Broadcast overlays</CardTitle>
            <Radio className="h-4 w-4 text-volt-300" />
          </CardHeader>
          <CardContent className="space-y-2">
            {(overlays.data?.length ?? 0) === 0 ? (
              <p className="text-sm text-slate-500">No overlays configured.</p>
            ) : (
              overlays.data?.map((overlay) => (
                <div key={overlay.id} className="rounded-lg bg-white/[0.03] px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-white">{overlay.name}</p>
                    <Badge tone={overlay.is_active ? 'green' : 'slate'}>{overlay.is_active ? 'Active' : 'Inactive'}</Badge>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <Link to={`/overlay/${overlay.token}`} target="_blank" className="text-[11px] font-semibold text-volt-300 hover:text-volt-200">
                      Open overlay
                    </Link>
                    <button type="button" onClick={() => void copy(overlay.token)} className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white">
                      <Copy className="h-3 w-3" />
                      Copy URL
                    </button>
                    <button type="button" onClick={() => deleteOverlay.mutate(overlay.id)} className="ml-auto text-slate-500 hover:text-red-300">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Create overlay</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <Input placeholder="Overlay name" value={overlayForm.name} onChange={(event) => setOverlayForm({ ...overlayForm, name: event.target.value })} />
            <div className="grid gap-2 sm:grid-cols-2">
              <Select value={overlayForm.theme} onChange={(event) => setOverlayForm({ ...overlayForm, theme: event.target.value })}>
                <option value="dark">Dark</option>
                <option value="light">Light</option>
                <option value="neon">Neon</option>
              </Select>
              <Select value={overlayForm.match_id} onChange={(event) => setOverlayForm({ ...overlayForm, match_id: event.target.value })}>
                <option value="">Tournament view</option>
                {matches.data?.data.map((match) => (
                  <option key={match.id} value={match.id}>
                    {match.label ?? `Round ${match.round}`} · #{match.id}
                  </option>
                ))}
              </Select>
            </div>
            <Button size="sm" disabled={!overlayForm.name} loading={createOverlay.isPending} onClick={() => createOverlay.mutate()}>
              Create overlay
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function SponsorsTab({ tournamentId, tournament, onChanged }: { tournamentId: number; tournament: Tournament; onChanged: () => void }) {
  const toast = useToast();
  const [attach, setAttach] = useState({ sponsor_id: '', package_id: '', placement: '' });

  const applications = useQuery({
    queryKey: ['sponsorship-applications', tournamentId],
    queryFn: () => apiPage<SponsorshipApplication>('/sponsorship-applications', { params: { tournament_id: tournamentId } }),
  });

  const sponsors = useQuery({
    queryKey: ['sponsors', 'approved-picker'],
    queryFn: () => apiPage<Sponsor>('/sponsors'),
  });

  const packages = useQuery({
    queryKey: ['sponsorship-packages'],
    queryFn: () => apiGet<SponsorshipPackage[]>('/sponsorship-packages'),
  });

  const review = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      apiPatch(`/sponsorship-applications/${id}`, { status }),
    onSuccess: () => {
      toast.success('Application updated');
      void applications.refetch();
      onChanged();
    },
    onError: (error) => toast.error('Could not update application', errorMessage(error)),
  });

  const attachSponsor = useMutation({
    mutationFn: () =>
      apiPost(`/tournaments/${tournamentId}/sponsors`, {
        sponsor_id: Number(attach.sponsor_id),
        package_id: attach.package_id ? Number(attach.package_id) : null,
        placement: attach.placement || null,
      }),
    onSuccess: () => {
      toast.success('Sponsor attached');
      setAttach({ sponsor_id: '', package_id: '', placement: '' });
      onChanged();
    },
    onError: (error) => toast.error('Could not attach sponsor', errorMessage(error)),
  });

  const detach = useMutation({
    mutationFn: (sponsorId: number) => apiDelete(`/tournaments/${tournamentId}/sponsors/${sponsorId}`),
    onSuccess: () => {
      toast.info('Sponsor detached');
      onChanged();
    },
    onError: (error) => toast.error('Could not detach sponsor', errorMessage(error)),
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Attached sponsors</CardTitle>
            <Share2 className="h-4 w-4 text-neon-400" />
          </CardHeader>
          <CardContent className="space-y-2">
            {(tournament.sponsors ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">No sponsors attached yet.</p>
            ) : (
              tournament.sponsors?.map((entry) => (
                <div key={entry.id} className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{entry.sponsor?.company_name ?? `Sponsor #${entry.sponsor_id}`}</p>
                    <p className="text-[11px] text-slate-500">
                      {entry.package?.name ?? 'Custom package'}{entry.placement ? ` · ${entry.placement}` : ''}
                    </p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => detach.mutate(entry.sponsor_id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Sponsorship applications</CardTitle>
            <Handshake className="h-4 w-4 text-volt-300" />
          </CardHeader>
          <CardContent className="space-y-2">
            {applications.isLoading ? (
              <LoadingState />
            ) : (applications.data?.data.length ?? 0) === 0 ? (
              <p className="text-sm text-slate-500">No applications for this event.</p>
            ) : (
              applications.data?.data.map((application) => (
                <div key={application.id} className="rounded-lg border border-white/[0.06] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-white">{application.sponsor?.company_name ?? `Sponsor #${application.sponsor_id}`}</p>
                    <Badge status={application.status} dot />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {application.package?.name ?? 'Custom proposal'} · submitted {formatDate(application.created_at)}
                  </p>
                  {application.message && <p className="mt-1 text-xs text-slate-400">{application.message}</p>}
                  {!['approved', 'rejected'].includes(application.status) && (
                    <div className="mt-2 flex gap-1">
                      <Button size="sm" onClick={() => review.mutate({ id: application.id, status: 'approved' })}>Approve</Button>
                      <Button size="sm" variant="secondary" onClick={() => review.mutate({ id: application.id, status: 'negotiating' })}>Negotiate</Button>
                      <Button size="sm" variant="ghost" onClick={() => review.mutate({ id: application.id, status: 'rejected' })}>Reject</Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Attach sponsor</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Select value={attach.sponsor_id} onChange={(event) => setAttach({ ...attach, sponsor_id: event.target.value })}>
            <option value="">Select sponsor</option>
            {(sponsors.data?.data ?? []).map((sponsor) => (
              <option key={sponsor.id} value={sponsor.id}>{sponsor.company_name}</option>
            ))}
          </Select>
          <Select value={attach.package_id} onChange={(event) => setAttach({ ...attach, package_id: event.target.value })}>
            <option value="">Custom package</option>
            {(packages.data ?? []).map((tier) => (
              <option key={tier.id} value={tier.id}>{tier.name}</option>
            ))}
          </Select>
          <Input placeholder="Placement e.g. title" value={attach.placement} onChange={(event) => setAttach({ ...attach, placement: event.target.value })} />
          <Button size="sm" className="w-full" disabled={!attach.sponsor_id} loading={attachSponsor.isPending} onClick={() => attachSponsor.mutate()}>
            Attach sponsor
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function FinanceTab({ tournamentId, currency }: { tournamentId: number; currency: string }) {
  const toast = useToast();

  const payouts = useQuery({
    queryKey: ['payouts', tournamentId],
    queryFn: () => apiGet<PrizePayout[]>(`/tournaments/${tournamentId}/payouts`),
  });

  const generate = useMutation({
    mutationFn: () => apiPost(`/tournaments/${tournamentId}/payouts/generate`),
    onSuccess: () => {
      toast.success('Prize payouts generated');
      void payouts.refetch();
    },
    onError: (error) => toast.error('Could not generate payouts', errorMessage(error)),
  });

  const mark = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      apiPatch(`/payouts/${id}`, { status }),
    onSuccess: () => {
      toast.success('Payout updated');
      void payouts.refetch();
    },
    onError: (error) => toast.error('Could not update payout', errorMessage(error)),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-slate-400">Generate payouts from the tournament prize distribution once results are final.</p>
        <Button size="sm" loading={generate.isPending} onClick={() => generate.mutate()}>
          Generate payouts
        </Button>
      </div>

      {payouts.isLoading ? (
        <LoadingState />
      ) : (payouts.data?.length ?? 0) === 0 ? (
        <EmptyState title="No payouts" description="Generate payouts after the tournament completes." icon={Wallet} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-arena-850/60">
          <Table>
            <THead>
              <TR>
                <TH>Placement</TH>
                <TH>Amount</TH>
                <TH>Status</TH>
                <TH>Reference</TH>
                <TH className="text-right">Actions</TH>
              </TR>
            </THead>
            <TBody>
              {payouts.data?.map((payout) => (
                <TR key={payout.id}>
                  <TD>#{payout.distribution?.placement ?? '—'} {payout.distribution?.label ?? ''}</TD>
                  <TD className="font-semibold text-white">{formatCurrency(payout.amount, payout.currency ?? currency)}</TD>
                  <TD><Badge status={payout.status} dot /></TD>
                  <TD className="text-xs text-slate-500">{payout.reference ?? '—'}</TD>
                  <TD className="text-right">
                    {payout.status !== 'paid' && (
                      <Button size="sm" variant="secondary" onClick={() => mark.mutate({ id: payout.id, status: 'paid' })}>
                        Mark paid
                      </Button>
                    )}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      )}
    </div>
  );
}

function SettingsTab({ tournament, onSaved }: { tournament: Tournament; onSaved: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({
    title: tournament.title,
    description: tournament.description ?? '',
    status: tournament.status,
    max_participants: String(tournament.max_participants ?? ''),
    entry_fee: String(tournament.entry_fee ?? 0),
    prize_pool: String(tournament.prize_pool ?? 0),
    starts_at: toInput(tournament.starts_at),
    registration_ends_at: toInput(tournament.registration_ends_at),
  });

  useEffect(() => {
    setForm({
      title: tournament.title,
      description: tournament.description ?? '',
      status: tournament.status,
      max_participants: String(tournament.max_participants ?? ''),
      entry_fee: String(tournament.entry_fee ?? 0),
      prize_pool: String(tournament.prize_pool ?? 0),
      starts_at: toInput(tournament.starts_at),
      registration_ends_at: toInput(tournament.registration_ends_at),
    });
  }, [tournament.id, tournament.starts_at, tournament.registration_ends_at, tournament.title, tournament.status]);

  const save = useMutation({
    mutationFn: () =>
      apiPut(`/tournaments/${tournament.id}`, {
        title: form.title,
        description: form.description || null,
        status: form.status,
        max_participants: form.max_participants ? Number(form.max_participants) : null,
        entry_fee: Number(form.entry_fee),
        prize_pool: Number(form.prize_pool),
        starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
        registration_ends_at: form.registration_ends_at ? new Date(form.registration_ends_at).toISOString() : null,
      }),
    onSuccess: () => {
      toast.success('Tournament updated');
      onSaved();
    },
    onError: (error) => toast.error('Could not save', errorMessage(error)),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tournament settings</CardTitle>
        <Settings className="h-4 w-4 text-slate-400" />
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Label htmlFor="set-title">Title</Label>
          <Input id="set-title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
        </div>
        <div>
          <Label htmlFor="set-desc">Description</Label>
          <Textarea id="set-desc" rows={4} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Label htmlFor="set-status">Status</Label>
            <Select id="set-status" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
              {['draft', 'published', 'registration_open', 'registration_closed', 'live', 'completed', 'suspended', 'cancelled'].map((status) => (
                <option key={status} value={status}>{labelize(status)}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="set-capacity">Max participants</Label>
            <Input id="set-capacity" type="number" value={form.max_participants} onChange={(event) => setForm({ ...form, max_participants: event.target.value })} />
          </div>
          <div>
            <Label htmlFor="set-fee">Entry fee</Label>
            <Input id="set-fee" type="number" value={form.entry_fee} onChange={(event) => setForm({ ...form, entry_fee: event.target.value })} />
          </div>
          <div>
            <Label htmlFor="set-prize">Prize pool</Label>
            <Input id="set-prize" type="number" value={form.prize_pool} onChange={(event) => setForm({ ...form, prize_pool: event.target.value })} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="set-start">Starts at</Label>
            <Input id="set-start" type="datetime-local" value={form.starts_at} onChange={(event) => setForm({ ...form, starts_at: event.target.value })} />
          </div>
          <div>
            <Label htmlFor="set-reg-end">Registration closes</Label>
            <Input id="set-reg-end" type="datetime-local" value={form.registration_ends_at} onChange={(event) => setForm({ ...form, registration_ends_at: event.target.value })} />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" loading={save.isPending} onClick={() => save.mutate()}>Save changes</Button>
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
            <CalendarClock className="h-3 w-3" />
            Saving updates the public event page immediately
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
