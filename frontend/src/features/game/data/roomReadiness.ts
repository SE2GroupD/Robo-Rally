import type { JoinedRoom } from '../api/roomApi';

/** Why the host cannot start yet, or null when every seat the host opened is filled and every pilot is ready. */
export function roomStartBlockReason(players: JoinedRoom['players'], maxPlayers = 2): string | null {
  const seats = Math.max(maxPlayers, 2);
  if (players.length < seats) {
    const missing = seats - players.length;
    return `Waiting for ${missing} more ${missing === 1 ? 'player' : 'players'} to join (${players.length}/${seats} players).`;
  }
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
