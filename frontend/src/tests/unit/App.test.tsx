import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../../App';
import { createTestSocket } from '../fixtures/gameStream';
import type * as GlobalSocket from '../../features/game/hooks/useGlobalSocket';
import type * as ApiClient from '../../features/game/api/apiClient';
import { deleteAccount } from '../../features/auth/api/deleteAccount';

let socket: ReturnType<typeof createTestSocket>;
vi.mock('../../features/game/hooks/useGlobalSocket', async (importOriginal) => ({
  ...(await importOriginal<typeof GlobalSocket>()),
  useGlobalSocket: () => socket.client,
}));
import { MapLayout } from '../../features/game/components/map/MapLayout';
import { defaultMapLayout } from '../fixtures/mapLayouts';
import type { MapLayoutData } from '../../features/game/types/MapLayout';
import { BrowserRouter } from 'react-router-dom';
import { neon } from '../../features/auth/lib/neon';

vi.mock('../../features/auth/lib/neon', () => ({
  neon: {
    useSession: vi.fn(),
    signOut: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('@neondatabase/neon-js/auth', () => {
  return {
    createAuthClient: () => ({
      getSession: vi.fn().mockResolvedValue({
        data: { session: { token: 'mock-jwt-token' }, user: { name: 'pilot', email: 'pilot@example.com' } },
        error: null,
      }),
    }),
  };
});
vi.mock('../../features/auth/api/deleteAccount', () => ({ deleteAccount: vi.fn() }));
vi.mock('../../features/game/api/apiClient', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  API_BASE_URL: 'http://localhost:8080/api',
}));

function renderApp() {
  return render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  );
}

async function expectPath(path: string) {
  await waitFor(() => expect(window.location.pathname).toBe(path));
}

vi.mock('../../features/game/components/map/Map', () => ({
  Map: ({ robots, layout }: { robots: { x: number; y: number }[]; layout?: MapLayoutData }) => (
    <>
      {layout && <MapLayout layout={layout} />}
      <output aria-label="Robot position">{robots.map((r) => `${r.x},${r.y}`).join(' ')}</output>
    </>
  ),
}));

const mockFetch = vi.fn();

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  localStorage.clear();
  mockFetch.mockReset();
  socket = createTestSocket();

  vi.mocked(neon.useSession).mockReturnValue({
    data: { session: { token: 'mock-token' }, user: { name: 'pilot', email: 'pilot@example.com' } },
    isPending: false,
    error: null,
  } as any);

  let roomStatus = 'WAITING';
  let robotX = 0; // the 'server' moves the robot once registers are submitted

  mockFetch.mockImplementation(async (url, init) => {
    const endpoint = String(url);

    const createResponse = (body: any) => ({
      ok: true,
      status: 200,
      clone: function () {
        return this;
      },
      text: async () => JSON.stringify(body),
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => body,
    });

    if (endpoint.endsWith('/maps')) return createResponse([defaultMapLayout]);

    const hand = {
      cards: ['MOVE_1', 'POWER_UP', 'POWER_UP', 'POWER_UP', 'POWER_UP'],
      drawPileCount: 5,
      discardPileCount: 0,
      playerId: 'host-id',
      lockedRegisters: [],
      isLockedIn: false,
    };

    if (endpoint.endsWith('/snapshot')) {
      return createResponse({
        hand,
        state: {
          revision: robotX + 1,
          readyPlayers: {},
          gameId: 'real-room',
          width: 13,
          height: 10,
          layout: defaultMapLayout,
          winner: null,
          robots: [{ playerId: 'host-id', x: robotX, y: 1, direction: 'EAST' }],
          tiles: [],
          round: 1,
          lockedInPlayerIds: [],
          checkpointProgress: [{ playerId: 'host-id', nextCheckpoint: 1, completedCheckpoints: [] }],
          totalCheckpoints: 4,
          lastResolution: null,
          pendingChoices: [],
        },
      });
    }
    if (endpoint.endsWith('/registers')) {
      robotX = 1;
      return createResponse({});
    }

    const hostRoom = {
      gameId: 'real-room',
      roomCode: 'ABC234',
      playerId: 'host-id',
      hostPlayerId: 'host-id',
      status: roomStatus,
      // Both seats the host opened are filled, so the battle can start.
      maxPlayers: 2,
      startBoardConfig: [
        { x: 0, y: 1, isSpawnPoint: true },
        { x: 0, y: 2, isSpawnPoint: true },
        { x: 0, y: 3, isSpawnPoint: true },
        { x: 1, y: 1, isSpawnPoint: true },
        { x: 1, y: 2, isSpawnPoint: true },
        { x: 1, y: 3, isSpawnPoint: true },
      ],
      players: [
        { playerId: 'host-id', playerName: 'pilot', startPosition: { x: 0, y: 1 }, avatarId: 1 },
        { playerId: 'guest-id', playerName: 'guest', startPosition: { x: 0, y: 2 }, avatarId: 2 },
      ],
    };

    const guestRoom = {
      ...hostRoom,
      playerId: 'guest-id',
      players: [
        { playerId: 'host-id', playerName: 'pilot', startPosition: { x: 0, y: 1 }, avatarId: 1 },
        { playerId: 'guest-id', playerName: 'guest', startPosition: { x: 0, y: 2 }, avatarId: 2 },
      ],
    };

    const publicRooms = [
      {
        gameId: 'public-room',
        roomName: 'Friday factory race',
        hostPlayerName: 'Mia',
        playerCount: 2,
        maxPlayers: 6,
        status: 'OPEN',
        mine: false,
      },
    ];

    if (endpoint.endsWith('/visibility')) {
      return createResponse({ ...hostRoom, publicRoom: JSON.parse(String(init?.body)).publicRoom });
    }
    if (endpoint.includes('/start-tile')) {
      const body = init?.body ? JSON.parse(String(init.body)) : { x: 0, y: 1 };
      hostRoom.players[0].startPosition = { x: body.x, y: body.y };
      return createResponse(hostRoom);
    }
    if (endpoint.endsWith('/games/active/list')) {
      return {
        ok: false,
        status: 404,
        clone() {
          return this;
        },
        text: async () => '',
        headers: new Headers(),
        json: async () => null,
      };
    }
    if (endpoint.endsWith('/games/active')) {
      return {
        ok: true,
        status: 204,
        clone() {
          return this;
        },
        text: async () => '',
        headers: new Headers(),
        json: async () => null,
      };
    }
    if (endpoint.endsWith('/games/public')) {
      if (init?.method === 'POST') return createResponse(hostRoom);
      return createResponse(publicRooms);
    }
    if (endpoint.endsWith('/games/public/public-room/join')) return createResponse(guestRoom);
    if (endpoint.includes('/games/join')) return createResponse(guestRoom);
    if (endpoint.endsWith('/start')) {
      roomStatus = 'STARTED';
      return createResponse({ ...hostRoom, status: 'STARTED' });
    }
    if (endpoint.endsWith('/leave')) return createResponse({});
    if (endpoint.includes('/games')) {
      if (init?.body && String(init.body).includes('guest')) return createResponse(guestRoom);
      return createResponse(hostRoom);
    }
    if (endpoint.includes('/registers')) return createResponse({});

    return createResponse({});
  });

  vi.stubGlobal('fetch', mockFetch);
});

afterEach(() => vi.unstubAllGlobals());

describe('application navigation', () => {
  it('supports logout and back navigation', async () => {
    const user = userEvent.setup();
    renderApp();
    await expectPath('/main-menu');
    expect(await screen.findByText('Pilot pilot')).toBeInTheDocument();

    vi.mocked(neon.useSession).mockReturnValue({ data: null, isPending: false, error: null } as any);
    await user.click(screen.getByRole('button', { name: 'My Profile' }));
    await user.click(screen.getByRole('menuitem', { name: 'Log Out' }));
    await expectPath('/login');
    expect(await screen.findByRole('button', { name: 'Log In' })).toBeInTheDocument();
  });

  it('starts a solo run on the server, lets the server move the robot, and leaves', async () => {
    const user = userEvent.setup();
    renderApp();
    await expectPath('/main-menu');
    await user.click(await screen.findByRole('button', { name: 'Start Training Run' }));
    await expectPath('/game');
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/games'),
      expect.objectContaining({ body: JSON.stringify({ playerName: 'pilot', training: true }) }),
    );
    await waitFor(() => expect(screen.getByLabelText('Robot position')).toHaveTextContent('0,1'));
    await screen.findByRole('button', { name: 'Ready' });
    expect(screen.getByRole('region', { name: 'Start board start' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Game board game-1' })).toBeInTheDocument();

    await waitFor(() => expect(screen.getAllByRole('img', { name: /Move 1|Power Up/ })).toHaveLength(5));
    const hand = within(screen.getByRole('heading', { name: 'Your Hand' }).parentElement!);
    for (let index = 0; index < 5; index++) await user.click(hand.getAllByRole('button')[0]);
    await user.click(screen.getByRole('button', { name: 'Ready' }));
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/game/real-room/registers'),
      expect.objectContaining({ method: 'POST' }),
    );
    await waitFor(() => expect(screen.getByLabelText('Robot position')).toHaveTextContent('1,1'), { timeout: 3000 });

    // Back to Menu steps away without stopping the match, then Rejoin returns to the game.
    await user.click(screen.getByRole('button', { name: 'Back to Menu' }));
    await expectPath('/main-menu');
    expect(mockFetch).not.toHaveBeenCalledWith(
      expect.stringContaining('/games/real-room/leave'),
      expect.objectContaining({ method: 'POST' }),
    );
    await user.click(await screen.findByRole('button', { name: 'Rejoin Ongoing Game (ABC234)' }));
    await expectPath('/game');

    // Leave Room permanently quits the match.
    await user.click(await screen.findByRole('button', { name: 'Leave Room' }));
    await expectPath('/main-menu');
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/games/real-room/leave'),
      expect.objectContaining({ method: 'POST' }),
    );
    expect(screen.queryByRole('button', { name: /Rejoin Ongoing Game/ })).not.toBeInTheDocument();
  });
});

describe('URL and session recovery', () => {
  it('redirects unsigned-in visitors to login', async () => {
    vi.mocked(neon.useSession).mockReturnValue({ data: null, isPending: false, error: null } as any);
    window.history.replaceState(null, '', '/game');
    renderApp();
    await expectPath('/login');
    expect(await screen.findByRole('button', { name: 'Log In' })).toBeInTheDocument();
  });

  it('redirects signed-in visitors from auth pages to menu', async () => {
    window.history.replaceState(null, '', '/login');
    renderApp();
    await expectPath('/main-menu');
    expect(await screen.findByText('Pilot pilot')).toBeInTheDocument();
  });

  it('redirects unknown paths to login if not authenticated', async () => {
    vi.mocked(neon.useSession).mockReturnValue({ data: null, isPending: false, error: null } as any);
    window.history.replaceState(null, '', '/unknown');
    renderApp();
    await expectPath('/login');
  });

  it('redirects unknown paths to main menu if authenticated', async () => {
    window.history.replaceState(null, '', '/unknown');
    renderApp();
    await expectPath('/main-menu');
  });
});

describe('room routes after the navigation merge', () => {
  it('lists public rooms, refreshes them, and joins a selected room', async () => {
    window.history.replaceState(null, '', '/main-menu');
    const user = userEvent.setup();
    renderApp();

    expect(screen.queryByRole('button', { name: 'Public Rooms' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Join Battle' }));
    await expectPath('/join-battle');
    expect(await screen.findByText('Friday factory race')).toBeInTheDocument();
    expect(screen.getByText('Host: Mia · 2 / 6 pilots')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() =>
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/games/public'),
        expect.objectContaining({ headers: expect.objectContaining({ Authorization: expect.stringMatching(/^Bearer /) }) }),
      ),
    );

    await user.click(screen.getByRole('button', { name: 'Join' }));
    await expectPath('/join-battle');
    expect(await screen.findByText('Guest · You')).toBeInTheDocument();
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/games/public/public-room/join'),
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('changes the hosted Battle Room from private to public and back', async () => {
    window.history.replaceState(null, '', '/main-menu');
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole('button', { name: 'Host Battle' }));
    await screen.findByText('ABC234');
    expect(screen.getByRole('button', { name: 'Private' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Public' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Public' })).toHaveAttribute('aria-pressed', 'true'));
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/games/real-room/visibility'),
      expect.objectContaining({ method: 'PUT', body: JSON.stringify({ publicRoom: true }) }),
    );
    await user.click(screen.getByRole('button', { name: 'Private' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Private' })).toHaveAttribute('aria-pressed', 'true'));
  });

  it('leaves a hosted room when browser navigation returns to the menu', async () => {
    window.history.replaceState(null, '', '/main-menu');
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole('button', { name: 'Host Battle' }));
    await expectPath('/host-battle');
    await screen.findByText('ABC234');

    await act(async () => {
      window.history.replaceState(null, '', '/main-menu');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    await expectPath('/main-menu');
    await waitFor(() =>
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/games/real-room/leave'),
        expect.objectContaining({ method: 'POST' }),
      ),
    );
  });

  // A longer timeout, because the game opens after the start countdown.
  it('creates a hosted run, shows the servers robot, and leaves using the server IDs', async () => {
    window.history.replaceState(null, '', '/main-menu');
    const user = userEvent.setup();
    renderApp();
    await user.click(screen.getByRole('button', { name: 'Host Battle' }));
    await expectPath('/host-battle');
    expect(await screen.findByText('ABC234')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Start Battle' }));
    // The game opens after the start countdown.
    // The countdown runs first: three numbers and the question, a second each.
    await waitFor(() => expect(screen.getByLabelText('Robot position')).toHaveTextContent('0,1'), { timeout: 6000 });
    await screen.findByRole('img', { name: 'Move 1' });
    const hand = within(screen.getByRole('heading', { name: 'Your Hand' }).parentElement!);
    for (let index = 0; index < 5; index++) await user.click(hand.getAllByRole('button')[0]);
    await user.click(screen.getByRole('button', { name: 'Ready' }));
    await waitFor(() => expect(screen.getByLabelText('Robot position')).toHaveTextContent('1,1'), { timeout: 3000 });

    expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining('/game/real-room/snapshot'), expect.anything());
    await user.click(screen.getByRole('button', { name: 'Back to Menu' }));
    await expectPath('/main-menu');
    expect(mockFetch).not.toHaveBeenCalledWith(
      expect.stringContaining('/games/real-room/leave'),
      expect.objectContaining({ method: 'POST' }),
    );
    expect(await screen.findByRole('button', { name: 'Rejoin Ongoing Game (ABC234)' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Quit' }));
    await waitFor(() =>
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/games/real-room/leave'),
        expect.objectContaining({ method: 'POST' }),
      ),
    );
    expect(screen.queryByRole('button', { name: /Rejoin Ongoing Game/ })).not.toBeInTheDocument();
  }, 15000);

  it('joins through the new route and returns to the menu after leaving', async () => {
    vi.mocked(neon.useSession).mockReturnValue({
      data: { session: { token: 'mock' }, user: { name: 'guest', email: 'guest@test.com' } },
      isPending: false,
      error: null,
    } as any);

    window.history.replaceState(null, '', '/main-menu');
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole('button', { name: 'Join Battle' }));
    await expectPath('/join-battle');
    await user.type(await screen.findByLabelText('Room code'), 'ABC234');
    await user.click(screen.getByRole('button', { name: 'Join Private Room' }));

    expect(await screen.findByText('Guest · You')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start Battle' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Leave Room' }));
    await expectPath('/main-menu');
    await user.click(await screen.findByRole('button', { name: 'Join Battle' }));
    expect(await screen.findByLabelText('Room code')).toHaveValue('');
  });

  it('rejoins an ongoing started game directly via Join Battle using the room code', async () => {
    vi.mocked(neon.useSession).mockReturnValue({
      data: { session: { token: 'mock' }, user: { name: 'guest', email: 'guest@test.com' } },
      isPending: false,
      error: null,
    } as any);

    const startedGuestRoom = {
      gameId: 'real-room',
      roomCode: 'ABC234',
      playerId: 'guest-id',
      hostPlayerId: 'host-id',
      status: 'STARTED',
      maxPlayers: 2,
      players: [
        { playerId: 'host-id', playerName: 'pilot', startPosition: { x: 0, y: 1 }, avatarId: 1 },
        { playerId: 'guest-id', playerName: 'guest', startPosition: { x: 0, y: 2 }, avatarId: 2 },
      ],
    };
    const baseImpl = mockFetch.getMockImplementation()!;
    mockFetch.mockImplementation(async (url, init) => {
      if (String(url).includes('/games/join') || String(url).includes('/games/real-room?playerId=guest-id')) {
        return {
          ok: true,
          status: 200,
          clone() {
            return this;
          },
          text: async () => JSON.stringify(startedGuestRoom),
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => startedGuestRoom,
        };
      }
      return baseImpl(url, init);
    });

    window.history.replaceState(null, '', '/main-menu');
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole('button', { name: 'Join Battle' }));
    await expectPath('/join-battle');
    await user.type(await screen.findByLabelText('Room code'), 'ABC234');
    await user.click(screen.getByRole('button', { name: 'Join Private Room' }));

    await expectPath('/game');
    await waitFor(() => expect(screen.getByLabelText('Robot position')).toHaveTextContent('0,1'));
  });

  it('discovers an active match from the server on a fresh browser and lets the player rejoin from Main Menu', async () => {
    vi.mocked(neon.useSession).mockReturnValue({
      data: { session: { token: 'mock' }, user: { name: 'guest', email: 'guest@test.com' } },
      isPending: false,
      error: null,
    } as any);

    const startedGuestRoom = {
      gameId: 'real-room',
      roomCode: 'ABC234',
      playerId: 'guest-id',
      hostPlayerId: 'host-id',
      status: 'STARTED',
      maxPlayers: 2,
      players: [
        { playerId: 'host-id', playerName: 'pilot', startPosition: { x: 0, y: 1 }, avatarId: 1 },
        { playerId: 'guest-id', playerName: 'guest', startPosition: { x: 0, y: 2 }, avatarId: 2 },
      ],
    };
    const baseImpl = mockFetch.getMockImplementation()!;
    mockFetch.mockImplementation(async (url, init) => {
      if (String(url).endsWith('/games/active') || String(url).includes('/games/real-room?playerId=guest-id')) {
        return {
          ok: true,
          status: 200,
          clone() {
            return this;
          },
          text: async () => JSON.stringify(startedGuestRoom),
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => startedGuestRoom,
        };
      }
      return baseImpl(url, init);
    });

    window.history.replaceState(null, '', '/main-menu');
    const user = userEvent.setup();
    renderApp();

    const rejoinBtn = await screen.findByRole('button', { name: 'Rejoin Ongoing Game (ABC234)' });
    await user.click(rejoinBtn);
    await expectPath('/game');
    await waitFor(() => expect(screen.getByLabelText('Robot position')).toHaveTextContent('0,1'));
  });

  it('lets a player with a paused battle play a training run or host another battle and still rejoin the paused battle on time', async () => {
    const pausedBattle = {
      gameId: 'paused-room',
      roomCode: 'PAUS01',
      playerId: 'host-id',
      hostPlayerId: 'host-id',
      status: 'STARTED',
      paused: true,
      pauseEndsAtEpochMs: Date.now() + 5 * 60_000,
      training: false,
      maxPlayers: 2,
      players: [
        { playerId: 'host-id', playerName: 'pilot', startPosition: { x: 0, y: 1 }, avatarId: 1 },
        { playerId: 'guest-id', playerName: 'guest', startPosition: { x: 0, y: 2 }, avatarId: 2 },
      ],
    };
    const trainingRoom = {
      gameId: 'training-room',
      roomCode: 'SOLO02',
      playerId: 'host-id',
      hostPlayerId: 'host-id',
      status: 'WAITING',
      training: true,
      maxPlayers: 6,
      players: [{ playerId: 'host-id', playerName: 'pilot', startPosition: { x: 0, y: 1 }, avatarId: 1 }],
    };

    let trainingActive = false;
    const baseImpl = mockFetch.getMockImplementation()!;
    mockFetch.mockImplementation(async (url, init) => {
      const endpoint = String(url);
      const okJson = (body: unknown) => ({
        ok: true,
        status: 200,
        clone() {
          return this;
        },
        text: async () => JSON.stringify(body),
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => body,
      });

      if (endpoint.endsWith('/games/active/list')) {
        return okJson(trainingActive ? [pausedBattle, { ...trainingRoom, status: 'STARTED', paused: false }] : [pausedBattle]);
      }
      if (endpoint.endsWith('/games') && init?.method === 'POST' && String(init.body).includes('"training":true')) {
        return okJson(trainingRoom);
      }
      if (endpoint.endsWith('/games/training-room/start')) {
        trainingActive = true;
        return okJson({ ...trainingRoom, status: 'STARTED' });
      }
      if (endpoint.endsWith('/games/training-room/leave')) {
        trainingActive = false;
        return okJson({});
      }
      if (endpoint.includes('/games/training-room?')) {
        return okJson({ ...trainingRoom, status: 'STARTED' });
      }
      if (endpoint.includes('/games/paused-room?')) {
        return okJson(pausedBattle);
      }
      if (endpoint.endsWith('/game/training-room/snapshot') || endpoint.endsWith('/game/paused-room/snapshot')) {
        const isPausedGame = endpoint.includes('paused-room');
        return okJson({
          hand: {
            cards: ['MOVE_1', 'POWER_UP', 'POWER_UP', 'POWER_UP', 'POWER_UP'],
            drawPileCount: 5,
            discardPileCount: 0,
            playerId: 'host-id',
            lockedRegisters: [],
            isLockedIn: false,
          },
          state: {
            revision: 1,
            readyPlayers: {},
            gameId: isPausedGame ? 'paused-room' : 'training-room',
            width: 13,
            height: 10,
            layout: defaultMapLayout,
            winner: null,
            robots: [{ playerId: 'host-id', x: isPausedGame ? 2 : 0, y: 1, direction: 'EAST' }],
            tiles: [],
            round: 1,
            lockedInPlayerIds: [],
            checkpointProgress: [{ playerId: 'host-id', nextCheckpoint: 1, completedCheckpoints: [] }],
            totalCheckpoints: 4,
            lastResolution: null,
            pendingChoices: [],
            pauseState: isPausedGame
              ? {
                  round: 1,
                  requestedByPlayerId: 'host-id',
                  status: 'PASSED',
                  votes: { 'host-id': true, 'guest-id': true },
                  pauseEndsAtEpochMs: pausedBattle.pauseEndsAtEpochMs,
                  resumeReadyPlayerIds: [],
                  pausedInCurrentRound: true,
                }
              : null,
          },
        });
      }
      return baseImpl(url, init);
    });

    window.history.replaceState(null, '', '/main-menu');
    const user = userEvent.setup();
    renderApp();

    // Paused battle appears on Main Menu with its room code and countdown.
    expect(await screen.findByRole('button', { name: 'Rejoin Paused Game (PAUS01)' })).toBeInTheDocument();

    // Start a training run while PAUS01 is paused.
    await user.click(screen.getByRole('button', { name: 'Start Training Run' }));
    await expectPath('/game');
    await waitFor(() => expect(screen.getByLabelText('Robot position')).toHaveTextContent('0,1'));

    // Inside the training run, the paused-match reminder banner is shown so the player can jump back on time.
    expect(await screen.findByText('Paused match (PAUS01)')).toBeInTheDocument();

    // Leaving the training run returns to Main Menu with PAUS01 still ready to rejoin.
    await user.click(screen.getByRole('button', { name: 'Leave Room' }));
    await expectPath('/main-menu');
    const rejoinPausedBtn = await screen.findByRole('button', { name: 'Rejoin Paused Game (PAUS01)' });

    // Rejoining PAUS01 opens the paused battle directly with its board state intact.
    await user.click(rejoinPausedBtn);
    await expectPath('/game');
    await waitFor(() => expect(screen.getByLabelText('Robot position')).toHaveTextContent('2,1'));
  });

  it('shows the paused-match reminder while hosting or joining another battle and switches back on time cleanly', async () => {
    const pausedBattle = {
      gameId: 'paused-room',
      roomCode: 'PAUS01',
      playerId: 'host-id',
      hostPlayerId: 'host-id',
      status: 'STARTED',
      paused: true,
      pauseEndsAtEpochMs: Date.now() + 2 * 60_000,
      training: false,
      maxPlayers: 2,
      players: [
        { playerId: 'host-id', playerName: 'pilot', startPosition: { x: 0, y: 1 }, avatarId: 1 },
        { playerId: 'guest-id', playerName: 'guest', startPosition: { x: 0, y: 2 }, avatarId: 2 },
      ],
    };

    const baseImpl = mockFetch.getMockImplementation()!;
    mockFetch.mockImplementation(async (url, init) => {
      const endpoint = String(url);
      const okJson = (body: unknown) => ({
        ok: true,
        status: 200,
        clone() {
          return this;
        },
        text: async () => JSON.stringify(body),
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => body,
      });

      if (endpoint.endsWith('/games/active/list')) return okJson([pausedBattle]);
      if (endpoint.includes('/games/paused-room?')) return okJson(pausedBattle);
      if (endpoint.endsWith('/game/paused-room/snapshot')) {
        return okJson({
          hand: {
            cards: ['MOVE_1', 'POWER_UP', 'POWER_UP', 'POWER_UP', 'POWER_UP'],
            drawPileCount: 5,
            discardPileCount: 0,
            playerId: 'host-id',
            lockedRegisters: [],
            isLockedIn: false,
          },
          state: {
            revision: 1,
            readyPlayers: {},
            gameId: 'paused-room',
            width: 13,
            height: 10,
            layout: defaultMapLayout,
            winner: null,
            robots: [{ playerId: 'host-id', x: 3, y: 1, direction: 'EAST' }],
            tiles: [],
            round: 1,
            lockedInPlayerIds: [],
            checkpointProgress: [{ playerId: 'host-id', nextCheckpoint: 1, completedCheckpoints: [] }],
            totalCheckpoints: 4,
            lastResolution: null,
            pendingChoices: [],
          },
        });
      }
      return baseImpl(url, init);
    });

    window.history.replaceState(null, '', '/main-menu');
    const user = userEvent.setup();
    renderApp();

    // Wait for paused match discovery, then open Host Battle.
    await screen.findByRole('button', { name: 'Rejoin Paused Game (PAUS01)' });
    await user.click(screen.getByRole('button', { name: 'Host Battle' }));
    await expectPath('/host-battle');
    await screen.findByText('ABC234');

    // Inside the hosted lobby, the paused-match reminder lets the player switch straight back to PAUS01,
    // leaving the waiting lobby cleanly on the server.
    const reminderRejoin = await screen.findByRole('button', { name: 'Rejoin PAUS01' });
    await user.click(reminderRejoin);
    await expectPath('/game');
    await waitFor(() => expect(screen.getByLabelText('Robot position')).toHaveTextContent('3,1'));
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/games/real-room/leave'),
      expect.objectContaining({ method: 'POST' }),
    );
  });
});

describe('session states', () => {
  it('shows a loading screen while the session is being checked', () => {
    vi.mocked(neon.useSession).mockReturnValue({ data: null, isPending: true, error: null } as any);
    renderApp();
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });

  it.each([
    [{ name: '', email: 'ada.l@example.com' }, 'Pilot ada.l'],
    [{ name: '', email: undefined }, 'Pilot Unknown Pilot'],
  ])('names a pilot without a display name from %j', async (user, subtitle) => {
    vi.mocked(neon.useSession).mockReturnValue({ data: { session: { token: 't' }, user }, isPending: false, error: null } as any);
    renderApp();
    expect(await screen.findByText(subtitle)).toBeInTheDocument();
  });
});

describe('change password navigation', () => {
  it('opens the protected page from the menu and returns', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(screen.getByRole('button', { name: 'My Profile' }));
    await user.click(screen.getByRole('menuitem', { name: 'Change Password' }));
    await expectPath('/change-password');
    expect(screen.getByLabelText('Current Password')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Back to Main Menu' }));
    await expectPath('/main-menu');
  });

  it('redirects unauthenticated visitors to login', async () => {
    vi.mocked(neon.useSession).mockReturnValue({ data: null, isPending: false, error: null } as never);
    window.history.replaceState(null, '', '/change-password');
    renderApp();
    await expectPath('/login');
    expect(screen.queryByLabelText('Current Password')).not.toBeInTheDocument();
  });

  it('waits for session resolution before displaying the page', () => {
    vi.mocked(neon.useSession).mockReturnValue({ data: null, isPending: true, error: null } as never);
    window.history.replaceState(null, '', '/change-password');
    renderApp();
    expect(screen.getByText('Loading...')).toBeInTheDocument();
    expect(screen.queryByLabelText('Current Password')).not.toBeInTheDocument();
  });
});

describe('account deletion', () => {
  beforeEach(() => {
    vi.mocked(deleteAccount).mockReset();
    vi.mocked(neon.signOut).mockClear();
  });

  it('deletes my account from the profile menu and logs me out', async () => {
    const user = userEvent.setup();
    vi.mocked(deleteAccount).mockResolvedValue(null);
    vi.mocked(neon.signOut).mockImplementationOnce(async () => {
      vi.mocked(neon.useSession).mockReturnValue({ data: null, isPending: false, error: null } as any);
      return undefined as never;
    });
    renderApp();
    await expectPath('/main-menu');

    await user.click(screen.getByRole('button', { name: 'My Profile' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete Account' }));
    await screen.findByRole('dialog', { name: 'Delete your account?' });
    await user.click(screen.getByRole('button', { name: 'Delete account' }));

    await expectPath('/login');
    expect(deleteAccount).toHaveBeenCalledTimes(1);
    expect(neon.signOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps me signed in on the main menu when I cancel', async () => {
    const user = userEvent.setup();
    renderApp();
    await expectPath('/main-menu');

    await user.click(screen.getByRole('button', { name: 'My Profile' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete Account' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.location.pathname).toBe('/main-menu');
    expect(deleteAccount).not.toHaveBeenCalled();
    expect(neon.signOut).not.toHaveBeenCalled();
  });
});
