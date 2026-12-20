import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowUpRight, FileWarning, Send, ShieldCheck, Upload } from 'lucide-react';
import { apiGet, apiPost, apiUpload, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { LoadingState, EmptyState } from '@/components/ui/blocks';
import type { Dispute, DisputeMessage, MatchEvidence } from '@/types';

interface DisputeDetail extends Dispute {
  messages?: DisputeMessage[];
  evidence?: MatchEvidence[];
}

export function DisputeConsole({
  disputeId,
  open,
  onClose,
  onChanged,
}: {
  disputeId: number | null;
  open: boolean;
  onClose: () => void;
  onChanged?: () => void;
}) {
  const { user, isAdmin, hasRole } = useAuth();
  const toast = useToast();
  const [message, setMessage] = useState('');
  const [internal, setInternal] = useState(false);
  const [status, setStatus] = useState('under_review');
  const [decision, setDecision] = useState('resolved');
  const [resolution, setResolution] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [evidenceNotes, setEvidenceNotes] = useState('');

  const detail = useQuery({
    queryKey: ['dispute', disputeId],
    queryFn: () => apiGet<DisputeDetail>(`/disputes/${disputeId}`),
    enabled: open && Boolean(disputeId),
  });

  const dispute = detail.data;
  const isOfficial = Boolean(
    isAdmin ||
      hasRole('referee') ||
      dispute?.assigned_to === user?.id ||
      (dispute?.tournament?.organizer_id && dispute.tournament.organizer_id === user?.id) ||
      dispute?.match?.referee_id === user?.id,
  );

  const refresh = () => {
    void detail.refetch();
    onChanged?.();
  };

  const postMessage = useMutation({
    mutationFn: () => apiPost(`/disputes/${disputeId}/messages`, { body: message, internal }),
    onSuccess: () => {
      setMessage('');
      toast.success('Message posted');
      refresh();
    },
    onError: (error) => toast.error('Could not post message', errorMessage(error)),
  });

  const changeStatus = useMutation({
    mutationFn: () => apiPost(`/disputes/${disputeId}/status`, { status }),
    onSuccess: () => {
      toast.success('Dispute status updated');
      refresh();
    },
    onError: (error) => toast.error('Could not update status', errorMessage(error)),
  });

  const resolve = useMutation({
    mutationFn: () => apiPost(`/disputes/${disputeId}/resolve`, { decision, notes: resolution }),
    onSuccess: () => {
      toast.success('Dispute resolved');
      setResolution('');
      refresh();
    },
    onError: (error) => toast.error('Could not resolve dispute', errorMessage(error)),
  });

  const escalate = useMutation({
    mutationFn: () => apiPost(`/disputes/${disputeId}/escalate`, { reason: resolution || null }),
    onSuccess: () => {
      toast.success('Dispute escalated');
      refresh();
    },
    onError: (error) => toast.error('Could not escalate dispute', errorMessage(error)),
  });

  const upload = useMutation({
    mutationFn: () => {
      if (!file) throw new Error('Choose a file first.');
      const form = new FormData();
      form.append('file', file);
      if (evidenceNotes) form.append('notes', evidenceNotes);
      return apiUpload(`/disputes/${disputeId}/evidence`, form);
    },
    onSuccess: () => {
      setFile(null);
      setEvidenceNotes('');
      toast.success('Evidence uploaded');
      refresh();
    },
    onError: (error) => toast.error('Upload failed', errorMessage(error)),
  });

  return (
    <Modal open={open} onClose={onClose} title="Dispute console" description={dispute?.title} className="max-w-3xl">
      {detail.isLoading ? (
        <LoadingState label="Loading dispute…" />
      ) : detail.isError || !dispute ? (
        <EmptyState title="Dispute unavailable" description="You may not have access to this dispute." icon={FileWarning} />
      ) : (
        <div className="space-y-5">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge status={dispute.status} dot />
              <span className="text-xs text-slate-500">{dispute.category}</span>
              <span className="text-xs text-slate-500">Raised {formatDateTime(dispute.created_at)}</span>
            </div>
            <p className="mt-2 whitespace-pre-line text-sm text-slate-300">{dispute.description}</p>
            <p className="mt-2 text-xs text-slate-500">
              By {dispute.raiser?.name ?? 'Unknown'}
              {dispute.tournament ? ` · ${dispute.tournament.title}` : ''}
            </p>
            {dispute.resolution_notes && (
              <p className="mt-3 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] p-3 text-xs text-emerald-200">
                Resolution: {dispute.resolution_notes}
              </p>
            )}
          </div>

          <div>
            <h3 className="font-display text-sm font-bold text-white">Conversation</h3>
            <div className="mt-2 max-h-64 space-y-2 overflow-y-auto pr-1">
              {(dispute.messages?.length ?? 0) === 0 ? (
                <p className="text-sm text-slate-500">No messages yet.</p>
              ) : (
                dispute.messages?.map((item) => (
                  <div key={item.id} className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-white">
                        {item.user?.name ?? 'User'}
                        {item.is_internal && <span className="ml-2 text-[10px] uppercase text-amber-300">Internal</span>}
                      </p>
                      <span className="text-[10px] text-slate-500">{formatDateTime(item.created_at)}</span>
                    </div>
                    <p className="mt-1 whitespace-pre-line text-sm text-slate-300">{item.body}</p>
                  </div>
                ))
              )}
            </div>
            <textarea
              className="mt-2 min-h-16 w-full rounded-lg border border-white/10 bg-arena-900/70 px-3 py-2 text-sm text-white outline-none focus:border-volt-500/50"
              placeholder="Add a response…"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button size="sm" disabled={!message.trim()} onClick={() => postMessage.mutate()} loading={postMessage.isPending}>
                <Send className="h-4 w-4" />
                Send
              </Button>
              {isOfficial && (
                <label className="flex items-center gap-1.5 text-xs text-slate-400">
                  <input type="checkbox" className="h-3.5 w-3.5 accent-volt-600" checked={internal} onChange={(event) => setInternal(event.target.checked)} />
                  Internal note
                </label>
              )}
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm font-bold text-white">Evidence</h3>
            <div className="mt-2 space-y-2">
              {(dispute.evidence?.length ?? 0) === 0 ? (
                <p className="text-sm text-slate-500">No evidence uploaded.</p>
              ) : (
                dispute.evidence?.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
                    <span className="truncate text-sm text-slate-300">{item.original_name ?? `Evidence #${item.id}`}</span>
                    {item.download_url && (
                      <a href={item.download_url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-volt-300">
                        Download
                      </a>
                    )}
                  </div>
                ))
              )}
            </div>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <Input type="file" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
              <Input placeholder="Notes" value={evidenceNotes} onChange={(event) => setEvidenceNotes(event.target.value)} />
              <Button size="sm" variant="secondary" disabled={!file} onClick={() => upload.mutate()} loading={upload.isPending}>
                <Upload className="h-4 w-4" />
                Upload
              </Button>
            </div>
          </div>

          {isOfficial && (
            <div className="space-y-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
              <h3 className="font-display text-sm font-bold text-white">Official actions</h3>
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-40 flex-1">
                  <Label htmlFor="dispute-status">Set status</Label>
                  <Select id="dispute-status" value={status} onChange={(event) => setStatus(event.target.value)}>
                    <option value="under_review">Under review</option>
                    <option value="waiting_for_evidence">Waiting for evidence</option>
                    <option value="escalated">Escalated</option>
                  </Select>
                </div>
                <Button size="sm" variant="secondary" onClick={() => changeStatus.mutate()} loading={changeStatus.isPending}>
                  <ShieldCheck className="h-4 w-4" />
                  Update
                </Button>
              </div>
              <div className="grid gap-2 sm:grid-cols-[160px_1fr]">
                <div>
                  <Label htmlFor="decision">Decision</Label>
                  <Select id="decision" value={decision} onChange={(event) => setDecision(event.target.value)}>
                    <option value="resolved">Resolved</option>
                    <option value="rejected">Rejected</option>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="resolution">Notes</Label>
                  <textarea
                    id="resolution"
                    className="min-h-20 w-full rounded-lg border border-white/10 bg-arena-900/70 px-3 py-2 text-sm text-white outline-none focus:border-volt-500/50"
                    value={resolution}
                    onChange={(event) => setResolution(event.target.value)}
                    placeholder="Decision notes…"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={!resolution.trim()} onClick={() => resolve.mutate()} loading={resolve.isPending}>
                  Resolve dispute
                </Button>
                <Button size="sm" variant="ghost" onClick={() => escalate.mutate()} loading={escalate.isPending}>
                  <ArrowUpRight className="h-4 w-4" />
                  Escalate
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
