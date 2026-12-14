import type { JoinedRoom } from '../api/roomApi';

/** The multiplayer lobby must fill every seat before its host can start. */
export function roomStartBlockReason({ players, maxPlayers = 6, startBoardConfig }: JoinedRoom): string | null {
  const seats = Math.max(2, Math.min(maxPlayers, startBoardConfig?.length ?? maxPlayers));
  if (players.length < seats) {
    const missing = seats - players.length;
    return `Waiting for ${missing} more ${missing === 1 ? 'player' : 'players'} to join (${players.length}/${seats} players).`;
  }
  return null;
}

export function hasMissingSelections(players: JoinedRoom['players']): boolean {
  return players.some((player) => player.avatarId == null || player.startPosition == null);
}

/** What a guest still has to choose before they are ready, or null when they are. */
export function playerSetupReason(player: JoinedRoom['players'][number] | undefined): string | null {
  const missing: string[] = [];
  if (player?.avatarId == null) missing.push('a robot');
  if (player?.startPosition == null) missing.push('a start tile');
  return missing.length ? `Please choose ${missing.join(' and ')}.` : null;
}
