import { useEffect } from 'react';
import { useGlobalSocket } from './useGlobalSocket';

const NO_READY_PLAYERS: Record<string, boolean> = {};
const HEARTBEAT_INTERVAL_MS = 5_000;

/**
 * Uses an inline Web Worker timer when available so background browser tabs
 * do not throttle presence heartbeats past the backend's 20-second timeout.
 */
function startHeartbeatTimer(onTick: () => void, intervalMs: number): () => void {
  if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL.createObjectURL === 'function') {
    let workerUrl: string | null = null;
    try {
      const blob = new Blob([`setInterval(() => postMessage(0), ${intervalMs});`], {
        type: 'application/javascript',
      });
      workerUrl = URL.createObjectURL(blob);
      const worker = new Worker(workerUrl);
      worker.onmessage = onTick;
      const cleanupUrl = workerUrl;
      return () => {
        worker.terminate();
        URL.revokeObjectURL(cleanupUrl);
      };
    } catch {
      if (workerUrl) URL.revokeObjectURL(workerUrl);
    }
  }
  const timer = setInterval(onTick, intervalMs);
  return () => clearInterval(timer);
}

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

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat();
      }
    };

    sendHeartbeat();
    const stopTimer = startHeartbeatTimer(sendHeartbeat, HEARTBEAT_INTERVAL_MS);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      stopTimer();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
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
