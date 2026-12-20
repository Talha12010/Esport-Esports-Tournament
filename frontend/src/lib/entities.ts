import type { MatchParticipant, Participant, TeamMember } from '@/types';

export function participantName(participant?: Participant | null): string {
  if (!participant) return 'TBD';
  return participant.team?.name ?? participant.user?.name ?? participant.user?.username ?? 'TBD';
}

export function participantMeta(participant?: Participant | null): string | undefined {
  if (!participant) return undefined;
  return participant.team?.region ?? participant.user?.profile?.country ?? undefined;
}

export function matchParticipantName(participant?: MatchParticipant | null): string {
  if (!participant) return 'TBD';
  if (participant.tournament_participant) {
    return participantName(participant.tournament_participant);
  }
  return participant.name ?? 'TBD';
}

export function memberName(member?: TeamMember | null): string {
  return member?.user?.name ?? member?.user?.username ?? 'Player';
}

export function displayUserName(user?: { name?: string; username?: string } | null): string {
  return user?.name ?? user?.username ?? 'Unknown';
}
