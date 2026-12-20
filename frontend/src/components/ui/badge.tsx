import { cn } from '@/lib/cn';
import { labelize } from '@/lib/format';

const toneMap: Record<string, string> = {
  green: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  red: 'border-red-500/30 bg-red-500/10 text-red-300',
  amber: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  violet: 'border-volt-500/30 bg-volt-500/10 text-volt-300',
  cyan: 'border-neon-400/30 bg-neon-400/10 text-cyan-300',
  slate: 'border-white/10 bg-white/5 text-slate-300',
  blue: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
};

const statusToneMap: Record<string, string> = {
  draft: 'slate',
  private: 'violet',
  published: 'blue',
  registration_open: 'green',
  registration_closed: 'amber',
  live: 'red',
  completed: 'blue',
  cancelled: 'slate',
  scheduled: 'slate',
  ready: 'cyan',
  pending_result: 'amber',
  under_review: 'violet',
  disputed: 'red',
  postponed: 'amber',
  pending: 'amber',
  approved: 'green',
  rejected: 'red',
  waitlisted: 'cyan',
  withdrawn: 'slate',
  correction_requested: 'amber',
  active: 'green',
  suspended: 'red',
  banned: 'red',
  inactive: 'slate',
  paid: 'green',
  not_required: 'slate',
  refunded: 'blue',
  requested: 'amber',
  failed: 'red',
  resolved: 'green',
  submitted: 'cyan',
  verified: 'green',
  reopened: 'amber',
  processing: 'amber',
};

export type BadgeTone = keyof typeof toneMap;

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  status?: string;
  dot?: boolean;
}

export function toneForStatus(status?: string | null): BadgeTone {
  if (!status) return 'slate';
  return (statusToneMap[status] as BadgeTone) ?? 'slate';
}

export function Badge({ className, tone, status, dot, children, ...props }: BadgeProps) {
  const resolvedTone = tone ?? toneForStatus(status);
  const isLive = status === 'live';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide',
        toneMap[resolvedTone],
        className,
      )}
      {...props}
    >
      {dot && (
        <span
          className={cn(
            'h-1.5 w-1.5 rounded-full bg-current',
            isLive && 'animate-pulse-live',
          )}
        />
      )}
      {children ?? labelize(status)}
    </span>
  );
}
