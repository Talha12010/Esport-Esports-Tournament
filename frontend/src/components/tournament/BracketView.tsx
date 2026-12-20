import { cn } from '@/lib/cn';
import { matchParticipantName } from '@/lib/entities';
import { EmptyState } from '@/components/ui/blocks';
import type { Bracket, BracketNode } from '@/types';

function NodeCard({ node }: { node: BracketNode }) {
  const match = node.match;
  const participants = [...(match?.participants ?? [])].sort((a, b) => a.side - b.side);

  return (
    <div
      className={cn(
        'w-60 rounded-xl border bg-arena-850 p-3 transition',
        match?.status === 'live'
          ? 'border-red-500/40 shadow-[0_0_24px_-8px_rgba(239,68,68,0.5)]'
          : 'border-white/[0.08]',
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="truncate text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          {match?.label ?? node.label ?? `Round ${node.round}`}
        </span>
        <span className="text-[10px] text-slate-600">{match?.status?.replace('_', ' ')}</span>
      </div>

      <div className="space-y-1.5">
        {participants.length === 0 && <p className="py-2 text-xs text-slate-500">Awaiting participants</p>}
        {participants.map((participant) => {
          const isWinner =
            participant.is_winner ||
            (match?.winner_participant_id != null &&
              match.winner_participant_id === participant.tournament_participant_id);
          return (
            <div
              key={participant.id}
              className={cn(
                'flex items-center justify-between gap-2 rounded-md px-2 py-1',
                isWinner ? 'bg-emerald-500/10' : 'bg-white/[0.02]',
              )}
            >
              <span className={cn('truncate text-xs', isWinner ? 'font-semibold text-emerald-200' : 'text-slate-300')}>
                {matchParticipantName(participant)}
              </span>
              <span className={cn('text-xs font-bold', isWinner ? 'text-emerald-200' : 'text-slate-400')}>
                {participant.score}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BracketSection({ title, nodes }: { title: string; nodes: BracketNode[] }) {
  const rounds = Array.from(new Set(nodes.map((node) => node.round))).sort((a, b) => a - b);

  return (
    <div className="mb-8">
      <h4 className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-volt-300">{title}</h4>
      <div className="no-scrollbar overflow-x-auto pb-2">
        <div className="flex min-w-max gap-8">
          {rounds.map((round) => {
            const roundNodes = nodes
              .filter((node) => node.round === round)
              .sort((a, b) => a.position - b.position);

            return (
              <div key={round} className="flex flex-col justify-around gap-4">
                <p className="mb-1 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                  {roundNodes[0]?.label ?? `Round ${round}`}
                </p>
                {roundNodes.map((node) => (
                  <NodeCard key={node.id} node={node} />
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const sectionOrder: Record<string, { key: string; title: string }> = {
  main: { key: 'main', title: 'Main Bracket' },
  winners: { key: 'winners', title: 'Winners Bracket' },
  losers: { key: 'losers', title: 'Losers Bracket' },
  grand_final: { key: 'grand_final', title: 'Grand Final' },
  reset_final: { key: 'reset_final', title: 'Reset Final' },
  third_place: { key: 'third_place', title: 'Third Place Match' },
  group: { key: 'group', title: 'Group Stage' },
  battle_royale: { key: 'battle_royale', title: 'Battle Royale' },
};

export function BracketView({ brackets }: { brackets: Bracket[] }) {
  const withNodes = brackets.filter((bracket) => (bracket.nodes?.length ?? 0) > 0);

  if (withNodes.length === 0) {
    return (
      <EmptyState
        title="Bracket not generated yet"
        description="The organizer has not published the tournament bracket. Check back soon."
      />
    );
  }

  return (
    <div>
      {withNodes.map((bracket) => {
        const groups = new Map<string, BracketNode[]>();
        for (const node of bracket.nodes ?? []) {
          const type = node.bracket_type ?? 'main';
          groups.set(type, [...(groups.get(type) ?? []), node]);
        }

        const ordered = Object.keys(sectionOrder)
          .filter((key) => groups.has(key))
          .map((key) => ({ key, title: sectionOrder[key].title, nodes: groups.get(key)! }));

        const extras = Array.from(groups.keys())
          .filter((key) => !sectionOrder[key])
          .map((key) => ({ key, title: key.replace(/_/g, ' '), nodes: groups.get(key)! }));

        return [...ordered, ...extras].map((section) => (
          <BracketSection key={`${bracket.id}-${section.key}`} title={section.title} nodes={section.nodes} />
        ));
      })}
    </div>
  );
}
