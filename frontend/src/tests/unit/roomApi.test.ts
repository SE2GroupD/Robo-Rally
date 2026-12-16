import type { JoinedRoom } from '../../features/game/api/roomApi';

const getSession = vi.fn();
vi.mock('@neondatabase/neon-js/auth', () => ({ createAuthClient: () => ({ getSession }) }));

const fetchMock = vi.fn();

/** The API client reads VITE_API_BASE_URL once at import, so each test imports a fresh copy. */
async function loadApi(baseUrl = 'https://api.test/api/') {
  vi.resetModules();
  vi.stubEnv('VITE_API_BASE_URL', baseUrl);
  return import('../../features/game/api/roomApi');
}

function reply(status: number, body?: unknown) {
  fetchMock.mockResolvedValueOnce({ ok: status >= 200 && status < 300, status, json: async () => body });
}

const lastCall = () => {
  const [url, init] = fetchMock.mock.calls.at(-1)!;
  return { url: url as string, init: init as RequestInit & { headers: Record<string, string> } };
};

const host = { playerId: 'p1', playerName: 'Ada', avatarId: null };
const guest = { playerId: 'p2', playerName: 'Bob', avatarId: 2 };
const room: JoinedRoom = {
  gameId: 'g1',
  roomCode: 'ABCDEF',
  playerId: 'p1',
  hostPlayerId: 'p1',
  status: 'WAITING',
  players: [host],
};
const joined: JoinedRoom = { ...room, playerId: 'p2', players: [host, guest] };

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  getSession.mockResolvedValue({ data: { session: { token: 'jwt' } } });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('authentication', () => {
  it('sends the session token as a bearer token', async () => {
    const api = await loadApi();
    reply(201, room);
    await api.createRoom('Ada');
    expect(lastCall().init.headers.Authorization).toBe('Bearer jwt');
  });

  it('refuses to call the server without a session token', async () => {
    const api = await loadApi();
    getSession.mockResolvedValue({ data: null });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(api.createRoom('Ada')).rejects.toThrow('User is not authenticated or token is missing');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    'createRoom',
    'joinRoom',
    'listPublicRooms',
    'setRoomVisibility',
    'setMaxPlayers',
    'setDeckOptions',
    'joinPublicRoom',
    'rejoinPublicRoom',
    'selectRobot',
    'setRobotName',
    'suggestRobotName',
    'kickPlayer',
    'leaveRoom',
  ] as const)('%s reports the service as unavailable when no API address is configured', async (name) => {
    const api = await loadApi('');
    const call = api[name] as (...args: unknown[]) => Promise<unknown>;
    await expect(call(room, 'x')).rejects.toThrow(/unavailable/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('createRoom', () => {
  it('posts the player name, with the training flag only for solo runs', async () => {
    const api = await loadApi();
    reply(201, room);
    await expect(api.createRoom('Ada')).resolves.toEqual(room);
    expect(lastCall().url).toBe('https://api.test/api/games');
    expect(JSON.parse(lastCall().init.body as string)).toEqual({ playerName: 'Ada' });

    reply(201, room);
    await api.createRoom('Ada', true);
    expect(JSON.parse(lastCall().init.body as string)).toEqual({ playerName: 'Ada', training: true });
  });

  it('sends the chosen player limit', async () => {
    const api = await loadApi();
    reply(201, { ...room, maxPlayers: 4 });
    await expect(api.createRoom('Ada', false, 4)).resolves.toMatchObject({ maxPlayers: 4 });
    expect(JSON.parse(lastCall().init.body as string)).toEqual({ playerName: 'Ada', maxPlayers: 4 });
  });

  it('rejects failed requests and malformed rooms', async () => {
    const api = await loadApi();
    reply(500);
    await expect(api.createRoom('Ada')).rejects.toThrow('Could not create the room');

    for (const bad of [
      null,
      { ...room, hostPlayerId: 'other' },
      { ...room, status: 'STARTED' },
      { ...room, players: [{ playerId: 'p1' }] },
      { ...room, players: [guest] },
    ]) {
      reply(201, bad);
      await expect(api.createRoom('Ada')).rejects.toThrow('unexpected response');
    }
  });
});

describe('joinRoom', () => {
  it('trims the code and returns the joined room', async () => {
    const api = await loadApi();
    reply(200, joined);
    await expect(api.joinRoom('  abcdef ', 'Bob')).resolves.toEqual(joined);
    expect(lastCall().url).toBe('https://api.test/api/games/join');
    expect(JSON.parse(lastCall().init.body as string)).toEqual({ roomCode: 'abcdef', playerName: 'Bob' });
  });

  it.each([
    [400, 'Check your room code'],
    [404, 'Could not find that room'],
    [409, 'This game has already started.'],
    [500, 'Could not join the room'],
  ])('explains a %i response', async (status, message) => {
    const api = await loadApi();
    reply(status);
    await expect(api.joinRoom('ABCDEF', 'Bob')).rejects.toThrow(message);
  });

  it('says when the room is full, apart from other conflicts', async () => {
    const api = await loadApi();
    reply(409, { error: 'ROOM_FULL', message: 'This room is full (4 / 4).', playerCount: 4, maxPlayers: 4 });
    const full = api.joinRoom('ABCDEF', 'Bob');
    await expect(full).rejects.toBeInstanceOf(api.RoomFullError);
    await expect(full).rejects.toMatchObject({
      playerCount: 4,
      maxPlayers: 4,
      message: 'All seats are taken. Ask the host to make room, or find another battle.',
    });

    reply(409, { error: 'ROOM_FULL', playerCount: 6, maxPlayers: 6 });
    await expect(api.joinRoom('ABCDEF', 'Bob')).rejects.toThrow(/^All seats are taken\. Find another battle\.$/);

    reply(409, { error: 'ROOM_FULL', message: 'This room is full.' });
    await expect(api.joinRoom('ABCDEF', 'Bob')).rejects.toThrow('This game has already started.');
    reply(409, { error: 'OTHER', message: 'Nope' });
    await expect(api.joinRoom('ABCDEF', 'Bob')).rejects.toThrow('This game has already started.');
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: async () => {
        throw new SyntaxError('empty');
      },
    });
    await expect(api.joinRoom('ABCDEF', 'Bob')).rejects.toThrow('This game has already started.');
  });

  it('explains network failures and malformed rooms', async () => {
    const api = await loadApi();
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    await expect(api.joinRoom('ABCDEF', 'Bob')).rejects.toThrow('Could not reach the room service');

    for (const bad of [
      { ...joined, hostPlayerId: '' },
      { ...joined, players: [guest] },
      { ...joined, players: [host] },
      { ...joined, players: [null] },
    ]) {
      reply(200, bad);
      await expect(api.joinRoom('ABCDEF', 'Bob')).rejects.toThrow('unexpected response');
    }
  });
});

describe('public rooms', () => {
  const listed = {
    gameId: 'g1',
    roomName: 'Friday',
    hostPlayerName: 'Ada',
    playerCount: 1,
    maxPlayers: 6,
    status: 'OPEN',
    mine: false,
  };

  it('lists rooms and validates each entry', async () => {
    const api = await loadApi();
    reply(200, [listed]);
    await expect(api.listPublicRooms(new AbortController().signal)).resolves.toEqual([listed]);
    expect(lastCall().url).toBe('https://api.test/api/games/public');

    reply(200, [{ ...listed, playerCount: 7 }]);
    await expect(api.listPublicRooms()).rejects.toThrow('unexpected response');
    reply(200, [{ ...listed, status: 'UNKNOWN' }]);
    await expect(api.listPublicRooms()).rejects.toThrow('unexpected response');
    reply(200, { rooms: [] });
    await expect(api.listPublicRooms()).rejects.toThrow('unexpected response');
    reply(503);
    await expect(api.listPublicRooms()).rejects.toThrow('Could not load public rooms');
  });

  it('joins a public room by id', async () => {
    const api = await loadApi();
    reply(200, joined);
    await expect(api.joinPublicRoom('g 1', 'Bob')).resolves.toEqual(joined);
    expect(lastCall().url).toBe('https://api.test/api/games/public/g%201/join');

    reply(200, { ...joined, status: 'STARTED' });
    await expect(api.joinPublicRoom('g1', 'Bob')).rejects.toThrow('unexpected response');
  });

  it.each([
    [400, 'Check the room details'],
    [404, 'no longer available'],
    [409, 'has already started'],
    [500, 'could not be completed'],
  ])('explains a %i response when joining', async (status, message) => {
    const api = await loadApi();
    reply(status);
    await expect(api.joinPublicRoom('g1', 'Bob')).rejects.toThrow(message);
  });

  it('says when a public room is full', async () => {
    const api = await loadApi();
    reply(409, { error: 'ROOM_FULL', message: 'This room is full (2 / 2).', playerCount: 2, maxPlayers: 2 });
    await expect(api.joinPublicRoom('g1', 'Bob')).rejects.toThrow('Ask the host to make room');
    reply(409, { error: 'ROOM_FULL', playerCount: 6, maxPlayers: 6 });
    await expect(api.joinPublicRoom('g1', 'Bob')).rejects.toThrow('All seats are taken. Find another battle.');
  });

  it('says when a public game finished before the join completed', async () => {
    const api = await loadApi();
    reply(409, { roomStatus: 'FINISHED' });
    await expect(api.joinPublicRoom('g1', 'Bob')).rejects.toThrow('already finished');
  });

  it('rejoins a started game by id with the current account', async () => {
    const api = await loadApi();
    const started = { ...joined, status: 'STARTED' };
    reply(200, started);
    await expect(api.rejoinPublicRoom('g1')).resolves.toEqual(started);
    expect(lastCall().url).toBe('https://api.test/api/games/public/g1/rejoin');
    expect(lastCall().init.headers.Authorization).toBe('Bearer jwt');

    reply(403);
    await expect(api.rejoinPublicRoom('g1')).rejects.toThrow('no longer in this room');
  });

  it('changes the player limit and validates the result', async () => {
    const api = await loadApi();
    reply(200, { ...room, maxPlayers: 3 });
    await expect(api.setMaxPlayers(room, 3)).resolves.toMatchObject({ maxPlayers: 3 });
    expect(lastCall().url).toBe('https://api.test/api/games/g1/max-players');
    expect(lastCall().init.method).toBe('PUT');
    expect(JSON.parse(lastCall().init.body as string)).toEqual({ maxPlayers: 3 });

    reply(409);
    await expect(api.setMaxPlayers(room, 1)).rejects.toMatchObject({ status: 409 });
  });

  it('changes the damage cards in the starting decks and validates the result', async () => {
    const api = await loadApi();
    reply(200, { ...room, wormInStartingDecks: true, trojanHorseInStartingDecks: false });
    await expect(
      api.setDeckOptions(room, { wormInStartingDecks: true, trojanHorseInStartingDecks: false }),
    ).resolves.toMatchObject({ wormInStartingDecks: true });
    expect(lastCall().url).toBe('https://api.test/api/games/g1/deck-options');
    expect(lastCall().init.method).toBe('PUT');
    expect(JSON.parse(lastCall().init.body as string)).toEqual({ wormInStartingDecks: true, trojanHorseInStartingDecks: false });

    reply(403);
    await expect(
      api.setDeckOptions(room, { wormInStartingDecks: false, trojanHorseInStartingDecks: false }),
    ).rejects.toMatchObject({ status: 403 });
    reply(200, { ...room, gameId: 'other' });
    await expect(api.setDeckOptions(room, { wormInStartingDecks: false, trojanHorseInStartingDecks: false })).rejects.toThrow(
      'Unexpected room response',
    );
  });

  it('does not report a closed room when only the deck options call is unknown to the server', async () => {
    const api = await loadApi();
    const off = { wormInStartingDecks: false, trojanHorseInStartingDecks: false };
    reply(404); // the PUT
    reply(200, room); // the room is still there
    await expect(api.setDeckOptions(room, off)).rejects.toMatchObject({ status: 501 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(lastCall().url).toMatch(/\/games\/g1\?/);
    expect(lastCall().init.method).toBe('GET');

    reply(404); // the PUT
    reply(404); // and the room is really gone
    await expect(api.setDeckOptions(room, off)).rejects.toMatchObject({ status: 404 });
  });

  it('changes visibility and validates the result', async () => {
    const api = await loadApi();
    reply(200, { ...room, publicRoom: true });
    await expect(api.setRoomVisibility(room, true)).resolves.toMatchObject({ publicRoom: true });
    expect(lastCall().init.method).toBe('PUT');
    expect(JSON.parse(lastCall().init.body as string)).toEqual({ publicRoom: true });

    reply(200, 'nope');
    await expect(api.setRoomVisibility(room, true)).rejects.toThrow('unexpected response');
    reply(403);
    await expect(api.setRoomVisibility(room, true)).rejects.toThrow('Could not change room visibility');
  });
});

describe('room lifecycle', () => {
  it('sends the automatic assignment flag only on a confirmed start', async () => {
    const api = await loadApi();
    for (const confirmed of [false, true]) {
      reply(200, { ...room, status: 'STARTED' });
      await api.startRoom(room, confirmed);
      expect(lastCall().url).toBe('https://api.test/api/games/g1/start');
      expect(lastCall().init.method).toBe('POST');
      expect(JSON.parse(lastCall().init.body as string)).toEqual(
        confirmed ? { playerId: 'p1', autoAssignMissing: true } : { playerId: 'p1' },
      );
    }
  });

  it('distinguishes a stale selection from other start conflicts', async () => {
    const api = await loadApi();
    reply(409, { code: 'INCOMPLETE_SELECTIONS' });
    await expect(api.startRoom(room)).rejects.toBeInstanceOf(api.IncompleteSelectionsError);
    reply(409, {});
    await expect(api.startRoom(room)).rejects.toMatchObject({ status: 409, message: 'Room request failed.' });
  });

  it('fetches, starts and leaves a room', async () => {
    const api = await loadApi();
    reply(200, room);
    await expect(api.fetchRoom(room, new AbortController().signal)).resolves.toEqual(room);
    expect(lastCall().url).toBe('https://api.test/api/games/g1?playerId=p1');
    expect(lastCall().init.method).toBe('GET');

    reply(200, { ...room, status: 'STARTED' });
    await expect(api.startRoom(room)).resolves.toMatchObject({ status: 'STARTED' });
    expect(lastCall().url).toBe('https://api.test/api/games/g1/start');

    reply(200, { ...joined, status: 'STARTED' });
    await expect(api.joinRoom('ABCDEF', 'Guest')).resolves.toMatchObject({ status: 'STARTED', playerId: 'p2' });

    reply(200, { ...joined, hostPlayerId: 'p2', status: 'STARTED' });
    await expect(api.fetchRoom(joined, new AbortController().signal)).resolves.toMatchObject({ hostPlayerId: 'p2' });

    reply(204);
    await expect(api.fetchActiveRoom()).resolves.toBeNull();
    reply(200, { ...joined, status: 'STARTED' });
    await expect(api.fetchActiveRoom()).resolves.toMatchObject({ gameId: 'g1', playerId: 'p2', status: 'STARTED' });
    expect(lastCall().url).toBe('https://api.test/api/games/active');
    reply(200, { ...joined, status: 'WAITING' });
    await expect(api.fetchActiveRoom()).resolves.toBeNull();
    reply(500);
    await expect(api.fetchActiveRoom()).resolves.toBeNull();

    // Multi-game active room listing preserves pause metadata and filters out non-started entries.
    const pausedRoom = { ...joined, gameId: 'g1', status: 'STARTED', paused: true, pauseEndsAtEpochMs: 1_900_000_000_000 };
    const runningRoom = { ...room, gameId: 'g2', roomCode: 'XYZ789', status: 'STARTED', paused: false, training: true };
    reply(200, [pausedRoom, { ...room, status: 'WAITING' }, runningRoom]);
    await expect(api.fetchActiveRooms()).resolves.toEqual([pausedRoom, runningRoom]);
    expect(lastCall().url).toBe('https://api.test/api/games/active/list');

    reply(200, []);
    await expect(api.fetchActiveRooms()).resolves.toEqual([]);

    // Falls back to /games/active when /games/active/list is unavailable on an older server.
    reply(404);
    reply(200, pausedRoom);
    await expect(api.fetchActiveRooms()).resolves.toEqual([pausedRoom]);
    expect(lastCall().url).toBe('https://api.test/api/games/active');

    reply(404);
    reply(204);
    await expect(api.fetchActiveRooms()).resolves.toBeNull();

    reply(204);
    await api.leaveRoom(room, { keepalive: true });
    expect(lastCall().url).toBe('https://api.test/api/games/g1/leave');
    expect(lastCall().init).toMatchObject({ keepalive: true, signal: undefined });
  });

  it('kicks a player with or without a reason', async () => {
    const api = await loadApi();
    reply(200, room);
    await expect(api.kickPlayer(joined, 'p2', 'INACTIVE')).rejects.toThrow('Unexpected room response.');
    reply(200, room);
    await expect(api.kickPlayer(room, 'p2', 'INACTIVE')).resolves.toEqual(room);
    expect(lastCall().url).toBe('https://api.test/api/games/g1/kick');
    expect(lastCall().init.method).toBe('POST');
    expect(JSON.parse(lastCall().init.body as string)).toEqual({ playerId: 'p2', reason: 'INACTIVE' });

    reply(200, room);
    await api.kickPlayer(room, 'p2', null);
    expect(JSON.parse(lastCall().init.body as string)).toEqual({ playerId: 'p2', reason: null });

    reply(409);
    await expect(api.kickPlayer(room, 'p2', null)).rejects.toMatchObject({ status: 409 });
  });

  it('tells a kicked player why, and anyone else refused only the status', async () => {
    const api = await loadApi();
    const signal = new AbortController().signal;
    reply(403, { error: 'KICKED', reason: 'NOT_READY' });
    await expect(api.fetchRoom(joined, signal)).rejects.toEqual(new api.KickedError('NOT_READY'));
    reply(403, { error: 'KICKED', reason: null });
    await expect(api.fetchRoom(joined, signal)).rejects.toMatchObject({ status: 403, reason: null });
    reply(403, { error: 'KICKED', reason: 42 });
    await expect(api.fetchRoom(joined, signal)).rejects.toMatchObject({ reason: null });

    reply(403, { error: 'FORBIDDEN' });
    const refused = await api.fetchRoom(joined, signal).catch((cause) => cause);
    expect(refused).not.toBeInstanceOf(api.KickedError);
    expect(refused).toMatchObject({ status: 403 });
    fetchMock.mockResolvedValueOnce({ ok: false, status: 403, json: async () => Promise.reject(new SyntaxError('empty')) });
    await expect(api.fetchRoom(joined, signal)).rejects.not.toBeInstanceOf(api.KickedError);
  });

  it('reports the HTTP status of failed room requests', async () => {
    const api = await loadApi();
    reply(404);
    await expect(api.startRoom(room)).rejects.toMatchObject({ name: 'Error', status: 404 });
  });

  it('rejects a room that belongs to someone else', async () => {
    const api = await loadApi();
    for (const bad of [
      null,
      { ...room, gameId: 'other' },
      { ...room, status: 'DONE' },
      { ...room, players: [{ ...host, avatarId: '1' }] },
      { ...room, players: [guest] },
    ]) {
      reply(200, bad);
      await expect(api.startRoom(room)).rejects.toThrow('Unexpected room response.');
    }
  });

  it('selects a robot and explains conflicts', async () => {
    const api = await loadApi();
    reply(200, { ...room, players: [{ ...host, avatarId: 3 }] });
    await expect(api.selectRobot(room, 3)).resolves.toMatchObject({ players: [{ avatarId: 3 }] });
    expect(JSON.parse(lastCall().init.body as string)).toEqual({ avatarId: 3 });

    for (const [status, message] of [
      [409, 'already selected'],
      [400, 'Invalid robot selection'],
      [500, 'Could not select robot'],
    ] as const) {
      reply(status);
      await expect(api.selectRobot(room, 3)).rejects.toMatchObject({ status, message: expect.stringContaining(message) });
    }
  });

  it('renames the robot and reports the HTTP status of rejections', async () => {
    const api = await loadApi();
    reply(200, { ...room, players: [{ ...host, robotName: 'Smash Bot' }] });
    await expect(api.setRobotName(room, ' Smash Bot ')).resolves.toMatchObject({ players: [{ robotName: 'Smash Bot' }] });
    expect(lastCall().url).toBe('https://api.test/api/games/g1/robot-name');
    expect(lastCall().init.method).toBe('PUT');
    expect(JSON.parse(lastCall().init.body as string)).toEqual({ robotName: ' Smash Bot ' });

    reply(409);
    await expect(api.setRobotName(room, 'Hammer Bot')).rejects.toMatchObject({ status: 409 });
  });

  it('asks for a robot name suggestion and checks the answer', async () => {
    const api = await loadApi();
    reply(200, { robotName: 'Turbo Toaster' });
    await expect(api.suggestRobotName(room)).resolves.toBe('Turbo Toaster');
    expect(lastCall().url).toBe('https://api.test/api/games/g1/robot-name/suggestion');
    expect(lastCall().init.method).toBe('POST');

    reply(200, {});
    await expect(api.suggestRobotName(room)).rejects.toThrow('unexpected response');
    reply(409);
    await expect(api.suggestRobotName(room)).rejects.toMatchObject({ status: 409 });
  });

  it('updates the map or start tile', async () => {
    const api = await loadApi();
    reply(200, room);
    await api.updateRoomSetup(room, 'start-tile', { mapId: 'm1', position: { x: 1, y: 2 } });
    expect(lastCall().url).toBe('https://api.test/api/games/g1/start-tile');
    expect(JSON.parse(lastCall().init.body as string)).toEqual({ mapId: 'm1', position: { x: 1, y: 2 } });

    reply(409);
    await expect(api.updateRoomSetup(room, 'map', { mapId: 'm2' })).rejects.toMatchObject({ status: 409 });
  });
});
