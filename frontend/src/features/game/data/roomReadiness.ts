import type { JoinedRoom } from '../api/roomApi';

export function roomStartBlockReason(players: JoinedRoom['players']): string | null {
  if (players.length < 2) return 'Waiting for at least 2 players to join.';
  const unready = players.filter((player) => player.avatarId == null || player.startPosition == null);
  if (!unready.length) return null;
  const details = unready.map((player) => {
    const missing: string[] = [];
    if (player.avatarId == null) missing.push('a robot');
    if (player.startPosition == null) missing.push('a start tile');
    return `${player.playerName} to select ${missing.join(' and ')}`;
  });
  return `Waiting for ${details.join(', ')}.`;
}

/** What a guest still has to choose before they are ready, or null when they are. */
export function playerSetupReason(player: JoinedRoom['players'][number] | undefined): string | null {
  const missing: string[] = [];
  if (player?.avatarId == null) missing.push('a robot');
  if (player?.startPosition == null) missing.push('a start tile');
  return missing.length ? `Please choose ${missing.join(' and ')}.` : null;
}
