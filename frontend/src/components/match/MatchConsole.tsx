import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  CalendarClock,
  CheckCircle2,
  FileCheck2,
  KeyRound,
  MessageSquare,
  Play,
  Send,
  ShieldAlert,
  Upload,
  XCircle,
} from 'lucide-react';
import { apiGet, apiPost, apiUpload, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatDateTime, labelize } from '@/lib/format';
import { matchParticipantName } from '@/lib/entities';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Label, FieldError } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Tabs } from '@/components/ui/tabs';
import { LoadingState, EmptyState } from '@/components/ui/blocks';
import type { GameMatch, MatchEvidence, MatchMessage, MatchResult } from '@/types';

interface MatchDetail extends GameMatch {
  room_credentials?: Record<string, string> | null;
  messages?: MatchMessage[];
  results?: MatchResult[];
}

interface MatchConsoleProps {
  matchId: number | null;
  open: boolean;
  onClose: () => void;
  onChanged?: () => void;
}

type Tab = 'match' | 'result' | 'messages' | 'evidence';

export function MatchConsole({ matchId, open, onClose, onChanged }: MatchConsoleProps) {
  const { user, isAdmin, hasRole } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('match');
  const [scores, setScores] = useState<Record<number, string>>({});
  const [notes, setNotes] = useState('');
  const [isDraw, setIsDraw] = useState(false);
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [announcement, setAnnouncement] = useState(false);
  const [room, setRoom] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [evidenceNotes, setEvidenceNotes] = useState('');

  const detail = useQuery({
    queryKey: ['match', matchId],
    queryFn: () => apiGet<MatchDetail>(`/matches/${matchId}`),
    enabled: open && Boolean(matchId),
  });

  const messages = useQuery({
    queryKey: ['match', matchId, 'messages'],
    queryFn: () => apiGet<MatchMessage[]>(`/matches/${matchId}/messages`),
    enabled: open && Boolean(matchId),
  });

  const evidence = useQuery({
    queryKey: ['match', matchId, 'evidence'],
    queryFn: () => apiGet<MatchEvidence[]>(`/matches/${matchId}/evidence`),
    enabled: open && Boolean(matchId),
  });

  const match = detail.data;

  useEffect(() => {
    if (!match || !open) return;
    const initial: Record<number, string> = {};
    for (const participant of match.participants ?? []) {
      initial[participant.tournament_participant_id] = String(participant.score ?? 0);
    }
    setScores(initial);
    setNotes('');
    setIsDraw(false);
    setNote('');
    setReason('');
    setRoom('');
    setScheduledAt('');
    setTab('match');
  }, [match?.id, open]);

  const refresh = () => {
    void detail.refetch();
    onChanged?.();
  };

  const action = useMutation({
    mutationFn: ({ url, payload }: { url: string; payload?: unknown; success: string }) =>
      apiPost<unknown>(url, payload),
    onSuccess: (_data, variables) => {
      toast.success(variables.success);
      refresh();
    },
    onError: (error) => toast.error('Action failed', errorMessage(error)),
  });

  const submit = useMutation({
    mutationFn: () =>
      apiPost<MatchResult>(`/matches/${matchId}/result`, {
        participants: (match?.participants ?? []).map((participant) => {
          const entry: Record<string, number> = {
            participant_id: participant.tournament_participant_id,
            score: Number(scores[participant.tournament_participant_id] ?? 0),
          };
          if (participant.placement != null) entry.placement = participant.placement;
          return entry;
        }),
        is_draw: isDraw,
        notes: notes || null,
      }),
    onSuccess: () => {
      toast.success('Result submitted', 'It is now awaiting verification.');
      setNotes('');
      refresh();
      void messages.refetch();
    },
    onError: (error) => toast.error('Could not submit result', errorMessage(error)),
  });

  const postMessage = useMutation({
    mutationFn: () => apiPost(`/matches/${matchId}/messages`, { body: message, announcement }),
    onSuccess: () => {
      setMessage('');
      setAnnouncement(false);
      void messages.refetch();
    },
    onError: (error) => toast.error('Could not post message', errorMessage(error)),
  });

  const upload = useMutation({
    mutationFn: () => {
      if (!file) throw new Error('Choose a file first.');
      const form = new FormData();
      form.append('file', file);
      if (evidenceNotes) form.append('notes', evidenceNotes);
      return apiUpload(`/matches/${matchId}/evidence`, form);
    },
    onSuccess: () => {
      toast.success('Evidence uploaded');
      setFile(null);
      setEvidenceNotes('');
      void evidence.refetch();
    },
    onError: (error) => toast.error('Upload failed', errorMessage(error)),
  });

  const latest = match?.latest_result;
  const isOfficial = Boolean(
    isAdmin ||
      hasRole('referee') ||
      match?.referee_id === user?.id ||
      (match?.tournament?.organizer_id && match.tournament.organizer_id === user?.id),
  );
  const canOperate = Boolean(isOfficial);
  const canStart = canOperate && ['scheduled', 'ready'].includes(match?.status ?? '');
  const canCancel = canOperate && !['completed', 'cancelled'].includes(match?.status ?? '');
  const resultStatus = latest?.status;
  const showOpponentActions = latest && ['submitted', 'accepted'].includes(resultStatus ?? '') && latest.submitted_by !== user?.id;
  const showOfficialActions = canOperate && latest && !['verified', 'rejected'].includes(resultStatus ?? '');

  const resultAction = (url: string, payload: unknown, success: string) =>
    action.mutate({ url, payload, success });

  return (
    <Modal open={open} onClose={onClose} title="Match console" description={match ? `${match.tournament?.title ?? 'Tournament'} · ${match.label ?? `Round ${match.round}`}` : 'Loading match…'} className="max-w-4xl">
      {detail.isLoading ? (
        <LoadingState label="Loading match…" />
      ) : detail.isError || !match ? (
        <EmptyState title="Match unavailable" description="This match could not be loaded." />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <Badge status={match.status} dot />
              <span className="text-xs text-slate-500">{formatDateTime(match.scheduled_at)}</span>
              {match.best_of && <span className="text-xs text-slate-500">Bo{match.best_of}</span>}
            </div>
            <div className="flex flex-wrap gap-2">
              {canStart && (
                <Button size="sm" onClick={() => action.mutate({ url: `/matches/${match.id}/start`, success: 'Match started.' })} loading={action.isPending}>
                  <Play className="h-4 w-4" />
                  Start
                </Button>
              )}
              {canCancel && (
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => resultAction(`/matches/${match.id}/cancel`, { reason: reason || note || 'Cancelled by official' }, 'Match cancelled.')}
                >
                  <XCircle className="h-4 w-4" />
                  Cancel
                </Button>
              )}
            </div>
          </div>

          <Tabs
            value={tab}
            onChange={(value) => setTab(value as Tab)}
            items={[
              { id: 'match', label: 'Overview' },
              { id: 'result', label: 'Result' },
              { id: 'messages', label: 'Messages', count: messages.data?.length },
              { id: 'evidence', label: 'Evidence', count: evidence.data?.length },
            ]}
          />

          {tab === 'match' && (
            <div className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-2">
                {(match.participants ?? []).map((participant) => (
                  <div
                    key={participant.id}
                    className={cn(
                      'flex items-center justify-between gap-3 rounded-xl border p-3',
                      participant.is_winner ? 'border-emerald-500/30 bg-emerald-500/[0.06]' : 'border-white/[0.06] bg-white/[0.02]',
                    )}
                  >
                    <span className="truncate text-sm font-semibold text-white">{matchParticipantName(participant)}</span>
                    <span className="font-display text-lg font-bold text-white">{participant.score}</span>
                  </div>
                ))}
              </div>

              {match.room_credentials && Object.keys(match.room_credentials).length > 0 && (
                <div className="rounded-xl border border-volt-500/20 bg-volt-500/[0.06] p-4">
                  <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-volt-300">
                    <KeyRound className="h-4 w-4" />
                    Room credentials
                  </p>
                  <div className="mt-2 space-y-1 text-sm text-slate-300">
                    {Object.entries(match.room_credentials).map(([key, value]) => (
                      <p key={key}>
                        <span className="text-slate-500">{labelize(key)}:</span> {value}
                      </p>
                    ))}
                  </div>
                </div>
              )}

              {canOperate && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                    <Label htmlFor="room">Publish room credentials</Label>
                    <textarea
                      id="room"
                      className="mt-1.5 min-h-20 w-full rounded-lg border border-white/10 bg-arena-900/70 px-3 py-2 text-sm text-white outline-none focus:border-volt-500/50"
                      placeholder="Lobby name, password, server…"
                      value={room}
                      onChange={(event) => setRoom(event.target.value)}
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      className="mt-2"
                      disabled={!room.trim()}
                      onClick={() => resultAction(`/matches/${match.id}/room`, { room_credentials: room }, 'Room published.')}
                    >
                      Publish
                    </Button>
                  </div>
                  <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                    <Label htmlFor="reschedule">Reschedule</Label>
                    <Input
                      id="reschedule"
                      type="datetime-local"
                      className="mt-1.5"
                      value={scheduledAt}
                      onChange={(event) => setScheduledAt(event.target.value)}
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      className="mt-2"
                      disabled={!scheduledAt}
                      onClick={() =>
                        resultAction(
                          `/matches/${match.id}/reschedule`,
                          { scheduled_at: new Date(scheduledAt).toISOString(), reason: reason || null },
                          'Match rescheduled.',
                        )
                      }
                    >
                      <CalendarClock className="h-4 w-4" />
                      Save
                    </Button>
                  </div>
                </div>
              )}

              {match.referee && (
                <p className="text-xs text-slate-500">
                  Referee: <span className="text-slate-300">{match.referee.name}</span>
                </p>
              )}
            </div>
          )}

          {tab === 'result' && (
            <div className="space-y-4">
              {latest ? (
                <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-display text-sm font-bold text-white">Latest result</p>
                    <Badge status={latest.status} dot />
                  </div>
                  <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                    {(latest.payload?.participants ?? []).map((entry) => {
                      const participant = (match.participants ?? []).find(
                        (item) => item.tournament_participant_id === entry.participant_id,
                      );
                      return (
                        <div key={entry.participant_id} className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2 text-sm">
                          <span className="truncate text-slate-300">{participant ? matchParticipantName(participant) : `Participant #${entry.participant_id}`}</span>
                          <span className="font-bold text-white">{entry.score}</span>
                        </div>
                      );
                    })}
                  </div>
                  {latest.notes && <p className="mt-2 text-xs text-slate-400">{latest.notes}</p>}
                  <p className="mt-2 text-[11px] text-slate-500">
                    Submitted {latest.submitter?.name ? `by ${latest.submitter.name}` : ''} · {formatDateTime(latest.created_at)}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {showOpponentActions && (
                      <>
                        <Button
                          size="sm"
                          onClick={() => resultAction(`/results/${latest.id}/accept`, {}, 'Result accepted.')}
                          loading={action.isPending}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Accept
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={!note.trim()}
                          onClick={() => resultAction(`/results/${latest.id}/dispute`, { reason: note, category: 'match_result' }, 'Dispute filed.')}
                        >
                          <ShieldAlert className="h-4 w-4" />
                          Dispute
                        </Button>
                      </>
                    )}
                    {showOfficialActions && (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => resultAction(`/results/${latest.id}/verify`, {}, 'Result verified.')}
                          loading={action.isPending}
                        >
                          <FileCheck2 className="h-4 w-4" />
                          Verify
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={!note.trim()}
                          onClick={() => resultAction(`/results/${latest.id}/reject`, { notes: note }, 'Result rejected.')}
                        >
                          <XCircle className="h-4 w-4" />
                          Reject
                        </Button>
                      </>
                    )}
                    {canOperate && ['verified', 'accepted', 'disputed'].includes(resultStatus ?? '') && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!note.trim()}
                        onClick={() => resultAction(`/results/${latest.id}/reopen`, { reason: note }, 'Result reopened.')}
                      >
                        Reopen
                      </Button>
                    )}
                  </div>
                  {(showOpponentActions || showOfficialActions) && (
                    <textarea
                      className="mt-3 min-h-16 w-full rounded-lg border border-white/10 bg-arena-900/70 px-3 py-2 text-sm text-white outline-none focus:border-volt-500/50"
                      placeholder="Reason / notes (required for disputing, rejecting, reopening)"
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                    />
                  )}
                </div>
              ) : (
                <p className="text-sm text-slate-400">No result submitted yet.</p>
              )}

              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                <p className="font-display text-sm font-bold text-white">Submit result</p>
                <div className="mt-3 space-y-2">
                  {(match.participants ?? []).map((participant) => (
                    <div key={participant.id} className="flex items-center justify-between gap-3">
                      <span className="truncate text-sm text-slate-300">{matchParticipantName(participant)}</span>
                      <Input
                        type="number"
                        min={0}
                        className="w-24 text-right"
                        value={scores[participant.tournament_participant_id] ?? '0'}
                        onChange={(event) =>
                          setScores((current) => ({ ...current, [participant.tournament_participant_id]: event.target.value }))
                        }
                      />
                    </div>
                  ))}
                </div>
                <label className="mt-3 flex items-center gap-2 text-xs text-slate-400">
                  <input type="checkbox" className="h-4 w-4 rounded border-white/20 accent-volt-600" checked={isDraw} onChange={(event) => setIsDraw(event.target.checked)} />
                  Declare a draw
                </label>
                <textarea
                  className="mt-3 min-h-16 w-full rounded-lg border border-white/10 bg-arena-900/70 px-3 py-2 text-sm text-white outline-none focus:border-volt-500/50"
                  placeholder="Notes for the officials (optional)"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
                <Button className="mt-3" size="sm" onClick={() => submit.mutate()} loading={submit.isPending}>
                  <Send className="h-4 w-4" />
                  Submit result
                </Button>
                <FieldError />
              </div>
            </div>
          )}

          {tab === 'messages' && (
            <div className="space-y-3">
              <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
                {messages.isLoading ? (
                  <LoadingState label="Loading messages…" />
                ) : (messages.data?.length ?? 0) === 0 ? (
                  <p className="text-sm text-slate-500">No messages yet.</p>
                ) : (
                  messages.data?.map((item) => (
                    <div key={item.id} className={cn('rounded-xl border p-3', item.is_announcement ? 'border-volt-500/30 bg-volt-500/[0.07]' : 'border-white/[0.06] bg-white/[0.02]')}>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-white">
                          {item.user?.name ?? 'User'}
                          {item.is_announcement && <span className="ml-2 text-[10px] uppercase text-volt-300">Announcement</span>}
                        </p>
                        <span className="text-[10px] text-slate-500">{formatDateTime(item.created_at)}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-line text-sm text-slate-300">{item.body}</p>
                    </div>
                  ))
                )}
              </div>
              <div className="flex items-end gap-2">
                <textarea
                  className="min-h-16 flex-1 rounded-lg border border-white/10 bg-arena-900/70 px-3 py-2 text-sm text-white outline-none focus:border-volt-500/50"
                  placeholder="Message the match…"
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                />
                <Button size="sm" disabled={!message.trim()} onClick={() => postMessage.mutate()} loading={postMessage.isPending}>
                  <MessageSquare className="h-4 w-4" />
                  Send
                </Button>
              </div>
              {canOperate && (
                <label className="flex items-center gap-2 text-xs text-slate-400">
                  <input type="checkbox" className="h-4 w-4 rounded border-white/20 accent-volt-600" checked={announcement} onChange={(event) => setAnnouncement(event.target.checked)} />
                  Post as announcement
                </label>
              )}
            </div>
          )}

          {tab === 'evidence' && (
            <div className="space-y-3">
              <div className="space-y-2">
                {evidence.isLoading ? (
                  <LoadingState label="Loading evidence…" />
                ) : (evidence.data?.length ?? 0) === 0 ? (
                  <p className="text-sm text-slate-500">No evidence uploaded.</p>
                ) : (
                  evidence.data?.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm text-white">{item.original_name ?? `Evidence #${item.id}`}</p>
                        <p className="text-[11px] text-slate-500">
                          {item.uploader?.name ?? 'Uploader'} · {formatDateTime(item.created_at)}
                        </p>
                        {item.notes && <p className="text-xs text-slate-400">{item.notes}</p>}
                      </div>
                      {item.download_url && (
                        <a href={item.download_url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-volt-300 hover:text-volt-200">
                          Download
                        </a>
                      )}
                    </div>
                  ))
                )}
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                <Label htmlFor="match-evidence">Upload evidence</Label>
                <Input
                  id="match-evidence"
                  type="file"
                  className="mt-1.5"
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                />
                <Input
                  className="mt-2"
                  placeholder="Notes (optional)"
                  value={evidenceNotes}
                  onChange={(event) => setEvidenceNotes(event.target.value)}
                />
                <Button className="mt-2" size="sm" variant="secondary" disabled={!file} onClick={() => upload.mutate()} loading={upload.isPending}>
                  <Upload className="h-4 w-4" />
                  Upload
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
