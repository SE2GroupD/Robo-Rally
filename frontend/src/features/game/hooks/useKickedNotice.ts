import { useEffect, useEffectEvent } from 'react';
import { toKickReason, type KickReason } from '../api/roomApi';
import { useGlobalSocket } from './useGlobalSocket';

/** Calls `onKicked` the moment the server says the host kicked this player, instead of waiting for the next refresh. */
export function useKickedNotice(gameId: string, playerId: string, onKicked: (reason: KickReason | null) => void) {
  const client = useGlobalSocket();
  const notify = useEffectEvent(onKicked);

  useEffect(() => {
    if (!client?.connected) return;
    const subscription = client.subscribe(`/topic/game/${gameId}/kicked`, (message) => {
      const event = JSON.parse(message.body);
      if (event?.playerId === playerId) notify(toKickReason(event.reason));
    });
    return () => subscription.unsubscribe();
  }, [gameId, playerId, client]);
}
