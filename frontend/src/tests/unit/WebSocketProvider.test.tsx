import { act, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { WebSocketProvider } from '../../app/WebSocketProvider';
import { useGlobalSocket, WebSocketContext } from '../../features/game/hooks/useGlobalSocket';
import { useInGameSocket } from '../../features/game/hooks/useInGameSocket';
import { useRobotNamePool } from '../../features/game/hooks/useRobotNamePool';
import { neon } from '../../features/auth/lib/neon';

vi.mock('../../features/auth/lib/neon', () => ({ neon: { useSession: vi.fn() } }));
vi.mock('sockjs-client', () => ({ default: vi.fn() }));
vi.mock('@stomp/stompjs', () => ({
  Client: vi.fn(function (this: Record<string, unknown>, config: Record<string, unknown>) {
    Object.assign(this, config, { activate: vi.fn(), deactivate: vi.fn(), connected: true });
  }),
}));

type FakeClient = {
  webSocketFactory: () => unknown;
  connectHeaders: Record<string, string>;
  onConnect: () => void;
  onDisconnect: () => void;
  onWebSocketClose: () => void;
  activate: ReturnType<typeof vi.fn>;
  deactivate: ReturnType<typeof vi.fn>;
};

const lastClient = () => vi.mocked(Client).mock.instances.at(-1) as unknown as FakeClient;

function SocketState() {
  return <output aria-label="Socket">{useGlobalSocket() ? 'connected' : 'offline'}</output>;
}

function signedIn(token: string | undefined) {
  vi.mocked(neon.useSession).mockReturnValue({ data: token ? { session: { token } } : null } as never);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('VITE_API_BASE_URL', 'https://game.example/api/');
});

afterEach(() => vi.unstubAllEnvs());

describe('WebSocketProvider', () => {
  it('does not open a socket without a signed-in session', () => {
    signedIn(undefined);
    render(<WebSocketProvider>{<SocketState />}</WebSocketProvider>);

    expect(Client).not.toHaveBeenCalled();
    expect(screen.getByRole('status', { name: 'Socket' })).toHaveTextContent('offline');
  });

  it('does not open a socket when no API address is configured', () => {
    vi.stubEnv('VITE_API_BASE_URL', '');
    signedIn('jwt-123');
    render(<WebSocketProvider>{<SocketState />}</WebSocketProvider>);

    expect(Client).not.toHaveBeenCalled();
  });

  it('connects to the STOMP endpoint under the API address with the bearer token', () => {
    signedIn('jwt-123');
    render(<WebSocketProvider>{<SocketState />}</WebSocketProvider>);

    const client = lastClient();
    expect(client.connectHeaders).toEqual({ Authorization: 'Bearer jwt-123' });
    expect(client.activate).toHaveBeenCalled();

    client.webSocketFactory();
    expect(SockJS).toHaveBeenCalledWith('https://game.example/api/ws-roborally', undefined, {
      transports: ['websocket', 'xhr-streaming', 'xhr-polling'],
      timeout: 5000,
    });
  });

  it('uses the current token immediately on initial connect and refreshes via getSession on reconnect', async () => {
    const getSession = vi.fn().mockResolvedValue({ data: { session: { token: 'jwt-refreshed' } } });
    (neon as unknown as { getSession?: typeof getSession }).getSession = getSession;
    try {
      signedIn('jwt-initial');
      render(<WebSocketProvider>{<SocketState />}</WebSocketProvider>);

      const client = lastClient() as FakeClient & { beforeConnect: () => Promise<void> };
      await client.beforeConnect();
      expect(getSession).not.toHaveBeenCalled();
      expect(client.connectHeaders).toEqual({ Authorization: 'Bearer jwt-initial' });

      await client.beforeConnect();
      expect(getSession).toHaveBeenCalledTimes(1);
      expect(client.connectHeaders).toEqual({ Authorization: 'Bearer jwt-refreshed' });
    } finally {
      delete (neon as unknown as { getSession?: typeof getSession }).getSession;
    }
  });

  it('shares the client only while it is connected, and closes it on unmount', () => {
    signedIn('jwt-123');
    const { unmount } = render(<WebSocketProvider>{<SocketState />}</WebSocketProvider>);
    const status = screen.getByRole('status', { name: 'Socket' });
    const client = lastClient();

    expect(status).toHaveTextContent('offline');
    act(() => client.onConnect());
    expect(status).toHaveTextContent('connected');
    act(() => client.onDisconnect());
    expect(status).toHaveTextContent('offline');

    unmount();
    expect(client.deactivate).toHaveBeenCalled();
  });
});

it('clears unexpected disconnects and exposes the same client again after reconnect', () => {
  signedIn('jwt-one');
  render(
    <WebSocketProvider>
      <SocketState />
    </WebSocketProvider>,
  );
  const client = lastClient();
  act(() => client.onConnect());
  act(() => client.onWebSocketClose());
  expect(screen.getByRole('status', { name: 'Socket' })).toHaveTextContent('offline');
  act(() => client.onConnect());
  expect(screen.getByRole('status', { name: 'Socket' })).toHaveTextContent('connected');
});

it('replaces the socket on token renewal and ignores callbacks from the old connection', () => {
  signedIn('jwt-one');
  const { rerender } = render(
    <WebSocketProvider>
      <SocketState />
    </WebSocketProvider>,
  );
  const old = lastClient();
  act(() => old.onConnect());
  signedIn('jwt-two');
  rerender(
    <WebSocketProvider>
      <SocketState />
    </WebSocketProvider>,
  );
  expect(old.deactivate).toHaveBeenCalled();
  expect(screen.getByRole('status', { name: 'Socket' })).toHaveTextContent('offline');
  const next = lastClient();
  act(() => next.onConnect());
  act(() => old.onWebSocketClose());
  expect(screen.getByRole('status', { name: 'Socket' })).toHaveTextContent('connected');
});

describe('useInGameSocket', () => {
  function withClient(client: unknown) {
    return ({ children }: { children: ReactNode }) => (
      <WebSocketContext.Provider value={client as Client}>{children}</WebSocketContext.Provider>
    );
  }
  it('uses authoritative readiness and sends the displayed round without optimistic updates', () => {
    const client = { connected: true, publish: vi.fn(), subscribe: vi.fn() };
    const { result } = renderHook(() => useInGameSocket('game-1', 'me', 3, { rival: true }), { wrapper: withClient(client) });
    act(() => result.current.sendReadyStatus(true));
    expect(client.publish).toHaveBeenCalledWith({
      destination: '/app/game/game-1/player-ready',
      body: JSON.stringify({ playerId: 'me', isReady: true, expectedRound: 3 }),
    });
    expect(result.current.readinessState).toEqual({ rival: true });
    expect(client.subscribe).not.toHaveBeenCalled();
  });
  it('does not send commands while recovery is incomplete', () => {
    const client = { connected: true, publish: vi.fn() };
    const { result } = renderHook(() => useInGameSocket('game-1', 'me', 1, {}, false), { wrapper: withClient(client) });
    act(() => result.current.sendReadyStatus(true));
    expect(client.publish).not.toHaveBeenCalled();
  });
  it('publishes periodic heartbeats while connected and enabled', () => {
    vi.useFakeTimers();
    try {
      const client = { connected: true, publish: vi.fn() };
      const { unmount } = renderHook(() => useInGameSocket('game-1', 'me', 1), { wrapper: withClient(client) });

      expect(client.publish).toHaveBeenCalledTimes(1);
      expect(client.publish).toHaveBeenLastCalledWith({
        destination: '/app/game/game-1/heartbeat',
        body: '',
      });

      act(() => vi.advanceTimersByTime(5_000));
      expect(client.publish).toHaveBeenCalledTimes(2);

      unmount();
      act(() => vi.advanceTimersByTime(5_000));
      expect(client.publish).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
  it('drives heartbeats via a Web Worker when supported and sends an immediate heartbeat when the tab becomes visible', () => {
    const terminate = vi.fn();
    let onMessage: (() => void) | null = null;
    class FakeWorker {
      set onmessage(handler: (() => void) | null) {
        onMessage = handler;
      }
      terminate = terminate;
    }
    const createObjectURL = vi.fn(() => 'blob:heartbeat');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('Worker', FakeWorker);
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;

    try {
      const client = { connected: true, publish: vi.fn() };
      const { unmount } = renderHook(() => useInGameSocket('game-1', 'me', 1), { wrapper: withClient(client) });

      expect(client.publish).toHaveBeenCalledTimes(1);
      act(() => onMessage?.());
      expect(client.publish).toHaveBeenCalledTimes(2);

      act(() => document.dispatchEvent(new Event('visibilitychange')));
      expect(client.publish).toHaveBeenCalledTimes(3);

      unmount();
      expect(terminate).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:heartbeat');
    } finally {
      vi.unstubAllGlobals();
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }
  });
});

describe('useRobotNamePool', () => {
  it('follows the robot names broadcast for the room and stops listening on unmount', () => {
    const handlers: ((message: { body: string }) => void)[] = [];
    const unsubscribe = vi.fn();
    const client = {
      connected: true,
      subscribe: vi.fn((_destination: string, handler: (message: { body: string }) => void) => {
        handlers.push(handler);
        return { unsubscribe };
      }),
    };
    const wrapper = ({ children }: { children: ReactNode }) => (
      <WebSocketContext.Provider value={client as unknown as Client}>{children}</WebSocketContext.Provider>
    );
    const { result, unmount } = renderHook(() => useRobotNamePool('game-1'), { wrapper });
    expect(result.current).toEqual([]);
    expect(client.subscribe).toHaveBeenCalledWith('/topic/game/game-1/robot-names', expect.any(Function));

    const reserved = [{ playerId: 'rival', robotName: 'Sir Sparks' }];
    act(() => handlers.forEach((handler) => handler({ body: JSON.stringify(reserved) })));
    expect(result.current).toEqual(reserved);

    unmount();
    expect(unsubscribe).toHaveBeenCalled();
  });

  it('stays empty without a connected socket', () => {
    expect(renderHook(() => useRobotNamePool('game-1')).result.current).toEqual([]);
  });
});
