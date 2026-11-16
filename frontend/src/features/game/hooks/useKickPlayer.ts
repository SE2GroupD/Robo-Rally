import { kickPlayer, type KickReason } from '../api/roomApi';
import type { useRoomSession } from './useRoomSession';

/** Host only: the kicked player disappears from the list at once and comes back if the server refuses. */
export function useKickPlayer({ room, runAction, setError }: ReturnType<typeof useRoomSession>) {
  return (playerId: string, reason: KickReason | null) =>
    runAction(
      () => kickPlayer(room, playerId, reason),
      () => setError('Could not kick that player. Please try again.'),
      (current) => ({ ...current, players: current.players.filter((player) => player.playerId !== playerId) }),
    );
}
