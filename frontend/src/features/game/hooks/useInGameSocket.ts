import { useEffect } from 'react';
import { useGlobalSocket } from './useGlobalSocket';

const NO_READY_PLAYERS: Record<string, boolean> = {};
const HEARTBEAT_INTERVAL_MS = 5_000;

/** Readiness is server-owned; this hook sends heartbeats and commands for the displayed round. */
export function useInGameSocket(
  gameId: string | undefined,
  currentPlayerId: string,
  currentRound: number | undefined,
  readinessState: Record<string, boolean> = NO_READY_PLAYERS,
  enabled = true,
) {
  const client = useGlobalSocket();

  useEffect(() => {
    if (!enabled || !client?.connected || !gameId) return;

    const sendHeartbeat = () => {
      if (client.connected) {
        client.publish({
          destination: `/app/game/${gameId}/heartbeat`,
          body: '',
        });
      }
    };

    sendHeartbeat();
    const timer = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [client, enabled, gameId]);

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
