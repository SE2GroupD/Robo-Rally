import { useEffect, useState } from 'react';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { neon } from '../features/auth/lib/neon';
import { WebSocketContext } from '../features/game/hooks/useGlobalSocket';

export function WebSocketProvider({ children }: { children: React.ReactNode }) {
  const [stompClient, setStompClient] = useState<Client | null>(null);

  const { data } = neon.useSession();
  const token = data?.session?.token;

  useEffect(() => {
    const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;
    if (!token || !apiBaseUrl) return;

    // VITE_API_BASE_URL already ends in /api.
    const socketUrl = `${apiBaseUrl.replace(/\/$/, '')}/ws-roborally`;

    const client = new Client({
      webSocketFactory: () => new SockJS(socketUrl),
      connectHeaders: {
        Authorization: `Bearer ${token}`,
      },

      onConnect: () => {
        setStompClient(client);
      },
      onDisconnect: () => setStompClient(null),
    });

    client.activate();

    return () => {
      client.deactivate();
    };
  }, [token]);

  return <WebSocketContext.Provider value={stompClient}>{children}</WebSocketContext.Provider>;
}
