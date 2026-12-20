import { EntityLogo } from '@/components/common/Entity';
import { EmptyState } from '@/components/ui/blocks';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { participantName } from '@/lib/entities';
import type { Standing } from '@/types';

export function StandingsTable({ standings }: { standings: Standing[] }) {
  if (standings.length === 0) {
    return (
      <EmptyState
        title="No standings yet"
        description="Standings are calculated automatically as matches are completed."
      />
    );
  }

  const sorted = [...standings].sort((a, b) => {
    if (a.placement && b.placement) return a.placement - b.placement;
    if (a.placement) return -1;
    if (b.placement) return 1;
    return Number(b.points) - Number(a.points);
  });

  return (
    <Table>
      <THead>
        <TR>
          <TH className="w-16">Rank</TH>
          <TH>Participant</TH>
          <TH className="text-center">P</TH>
          <TH className="text-center">W</TH>
          <TH className="text-center">D</TH>
          <TH className="text-center">L</TH>
          <TH className="text-center">Diff</TH>
          <TH className="text-right">Points</TH>
        </TR>
      </THead>
      <TBody>
        {sorted.map((standing, index) => {
          const participant = standing.participant;
          const name = participantName(participant);
          const rank = standing.placement ?? index + 1;
          return (
            <TR key={standing.id}>
              <TD>
                <span
                  className={
                    rank === 1
                      ? 'inline-flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 font-bold text-amber-300'
                      : 'inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/5 font-bold text-slate-400'
                  }
                >
                  {rank}
                </span>
              </TD>
              <TD>
                <div className="flex items-center gap-3">
                  <EntityLogo
                    src={participant?.team?.logo_url ?? participant?.user?.avatar_url}
                    name={name}
                    size="sm"
                    rounded="full"
                  />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{name}</p>
                    {standing.group && <p className="text-[11px] text-slate-500">{standing.group.name}</p>}
                  </div>
                </div>
              </TD>
              <TD className="text-center">{standing.played}</TD>
              <TD className="text-center text-emerald-300">{standing.wins}</TD>
              <TD className="text-center">{standing.draws}</TD>
              <TD className="text-center text-red-300">{standing.losses}</TD>
              <TD className="text-center">{standing.score_for - standing.score_against}</TD>
              <TD className="text-right font-display font-bold text-white">{Number(standing.points)}</TD>
            </TR>
          );
        })}
      </TBody>
    </Table>
  );
}
