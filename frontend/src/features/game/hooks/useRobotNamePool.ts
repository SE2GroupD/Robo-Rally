import { useEffect, useState } from 'react';
import type { ReservedRobotName } from '../api/roomApi';
import { useGlobalSocket } from './useGlobalSocket';

/** Live list of the robot names saved or offered in a room, pushed by the server whenever it changes. */
export function useRobotNamePool(gameId: string) {
  const [reserved, setReserved] = useState<ReservedRobotName[]>([]);
  const client = useGlobalSocket();

  useEffect(() => {
    if (!client?.connected) return;
    const subscription = client.subscribe(`/topic/room/${gameId}/robot-names`, (message) => {
      setReserved(JSON.parse(message.body));
    });
    return () => subscription.unsubscribe();
  }, [gameId, client]);

  return reserved;
}
