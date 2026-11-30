import { useEffect, useState } from 'react';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { neon } from '../features/auth/lib/neon';
import { WebSocketContext } from '../features/game/hooks/useGlobalSocket';

export function WebSocketProvider({ children }: { children: React.ReactNode }) {
  const [connection, setConnection] = useState<{ client: Client; token: string } | null>(null);

  const { data } = neon.useSession();
  const token = data?.session?.token;

  useEffect(() => {
    const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;
    if (!token || !apiBaseUrl) return;

    // VITE_API_BASE_URL already ends in /api.
    const socketUrl = `${apiBaseUrl.replace(/\/$/, '')}/ws-roborally`;

    let active = true;
    let firstConnect = true;
    const disconnected = () => {
      if (active) setConnection(null);
    };
    const client = new Client({
      reconnectDelay: 1000,
      connectionTimeout: 10000,
      webSocketFactory: () =>
        new SockJS(socketUrl, undefined, {
          transports: ['websocket', 'xhr-streaming', 'xhr-polling'],
          timeout: 5000,
        }),
      connectHeaders: {
        Authorization: `Bearer ${token}`,
      },
      beforeConnect: async () => {
        if (firstConnect) {
          firstConnect = false;
          return;
        }
        if (typeof neon.getSession !== 'function') return;
        try {
          const fresh = await neon.getSession();
          const freshToken = fresh.data?.session?.token;
          if (freshToken) {
            client.connectHeaders = { Authorization: `Bearer ${freshToken}` };
          }
        } catch {
          // Keep the last known token if session lookup fails transiently.
        }
      },

      onConnect: () => {
        if (active) setConnection({ client, token });
      },
      onDisconnect: disconnected,
      onWebSocketClose: disconnected,
      onStompError: () => {
        disconnected();
        client.forceDisconnect();
      },
    });

    const offline = () => {
      disconnected();
      client.forceDisconnect();
    };
    window.addEventListener('offline', offline);
    client.activate();

    return () => {
      active = false;
      window.removeEventListener('offline', offline);
      void client.deactivate();
    };
  }, [token]);

  return (
    <WebSocketContext.Provider value={connection && connection.token === token ? connection.client : null}>
      {children}
    </WebSocketContext.Provider>
  );
}
