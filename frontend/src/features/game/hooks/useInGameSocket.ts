import { useGlobalSocket } from './useGlobalSocket';

const NO_READY_PLAYERS: Record<string, boolean> = {};

/** Readiness is server-owned; this hook only sends commands for the displayed round. */
export function useInGameSocket(
  gameId: string | undefined,
  currentPlayerId: string,
  currentRound: number | undefined,
  readinessState: Record<string, boolean> = NO_READY_PLAYERS,
  enabled = true,
) {
  const client = useGlobalSocket();
  const sendReadyStatus = (isReady: boolean) => {
    if (enabled && client?.connected && gameId && currentRound !== undefined) {
      client.publish({
        destination: `/app/game/${gameId}/player-ready`,
        body: JSON.stringify({ playerId: currentPlayerId, isReady, expectedRound: currentRound }),
      });
    }
  };
  return { readinessState, sendReadyStatus };
}
