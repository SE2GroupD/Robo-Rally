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
    expect(SockJS).toHaveBeenCalledWith('https://game.example/api/ws-roborally');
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

describe('useInGameSocket', () => {
  function fakeStomp() {
    const handlers: ((message: { body: string }) => void)[] = [];
    const unsubscribe = vi.fn();
    const client = {
      connected: true,
      subscribe: vi.fn((_destination: string, handler: (message: { body: string }) => void) => {
        handlers.push(handler);
        return { unsubscribe };
      }),
      publish: vi.fn(),
    };
    const deliver = (event: object) => act(() => handlers.forEach((handler) => handler({ body: JSON.stringify(event) })));
    return { client, unsubscribe, deliver };
  }

  function withClient(client: unknown) {
    return ({ children }: { children: ReactNode }) => (
      <WebSocketContext.Provider value={client as Client}>{children}</WebSocketContext.Provider>
    );
  }

  it('records ready events broadcast for the game', () => {
    const { client, deliver } = fakeStomp();
    const { result } = renderHook(() => useInGameSocket('game-1', 'me', 1), { wrapper: withClient(client) });

    expect(client.subscribe).toHaveBeenCalledWith('/topic/game/game-1/ready-status', expect.any(Function));
    deliver({ playerId: 'rival', isReady: true });

    expect(result.current.readinessState).toEqual({ rival: true });
  });

  it('publishes the local player as ready and shows it immediately', () => {
    const { client } = fakeStomp();
    const { result } = renderHook(() => useInGameSocket('game-1', 'me', 1), { wrapper: withClient(client) });

    act(() => result.current.sendReadyStatus(true));

    expect(client.publish).toHaveBeenCalledWith({
      destination: '/app/game/game-1/player-ready',
      body: JSON.stringify({ playerId: 'me', isReady: true }),
    });
    expect(result.current.readinessState).toEqual({ me: true });
  });

  it('clears readiness when a new round starts and unsubscribes on unmount', () => {
    const { client, deliver, unsubscribe } = fakeStomp();
    const { result, rerender, unmount } = renderHook(({ round }) => useInGameSocket('game-1', 'me', round), {
      wrapper: withClient(client),
      initialProps: { round: 1 },
    });
    deliver({ playerId: 'rival', isReady: true });

    rerender({ round: 2 });
    expect(result.current.readinessState).toEqual({});

    unmount();
    expect(unsubscribe).toHaveBeenCalled();
  });

  it('does nothing without a game or a connected socket', () => {
    const { client } = fakeStomp();
    const noGame = renderHook(() => useInGameSocket(undefined, 'me', 1), { wrapper: withClient(client) });
    act(() => noGame.result.current.sendReadyStatus(true));

    const offline = renderHook(() => useInGameSocket('game-1', 'me', 1), { wrapper: withClient(null) });
    act(() => offline.result.current.sendReadyStatus(true));

    expect(client.subscribe).not.toHaveBeenCalled();
    expect(client.publish).not.toHaveBeenCalled();
    expect(noGame.result.current.readinessState).toEqual({});
    expect(offline.result.current.readinessState).toEqual({});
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
