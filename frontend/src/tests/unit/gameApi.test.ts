import { defaultMapLayout } from '../fixtures/mapLayouts';

const getSession = vi.fn();
vi.mock('@neondatabase/neon-js/auth', () => ({ createAuthClient: () => ({ getSession }) }));

const fetchMock = vi.fn();

/** The API client reads VITE_API_BASE_URL once at import, so each test imports a fresh copy. */
async function loadApi(baseUrl = 'https://api.test/api/') {
  vi.resetModules();
  vi.stubEnv('VITE_API_BASE_URL', baseUrl);
  return import('../../features/game/api/gameApi');
}

function reply(status: number, body?: unknown) {
  fetchMock.mockResolvedValueOnce({ ok: status >= 200 && status < 300, status, json: async () => body });
}

const lastCall = () => {
  const [url, init] = fetchMock.mock.calls.at(-1)!;
  return { url: url as string, init: init as RequestInit & { headers: Record<string, string> } };
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  getSession.mockResolvedValue({ data: { session: { token: 'jwt' } } });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('game requests', () => {
  it('fetches the hand and submits registers', async () => {
    const api = await loadApi('https://api.test/api');
    const hand = {
      playerId: 'p1',
      cards: ['MOVE_1'],
      drawPileCount: 1,
      discardPileCount: 0,
      lockedRegisters: [],
      isLockedIn: false,
    };
    reply(200, hand);
    await expect(api.fetchPlayerHand('g1')).resolves.toEqual(hand);
    expect(lastCall().url).toBe('https://api.test/api/game/g1/hand');

    reply(200);
    await api.submitProgramRegister('g1', { registers: ['MOVE_1', 'MOVE_1', 'MOVE_1', 'MOVE_1', 'MOVE_1'] });
    expect(lastCall().url).toBe('https://api.test/api/game/g1/registers');

    reply(500);
    await expect(api.fetchPlayerHand('g1')).rejects.toThrow('Failed to fetch hand');
    reply(409);
    await expect(api.submitProgramRegister('g1', { registers: [] })).rejects.toThrow('Failed to submit registers');
  });

  it('sends a Weasel Routine choice', async () => {
    const api = await loadApi('https://api.test/api');
    reply(204);
    await api.submitChoice('g1', 'TURN_RIGHT');
    expect(lastCall().url).toBe('https://api.test/api/game/g1/choice');
    expect(lastCall().init).toMatchObject({ method: 'POST', body: JSON.stringify({ choice: 'TURN_RIGHT' }) });

    reply(409);
    await expect(api.submitChoice('g1', 'MOVE_1')).rejects.toThrow('Failed to submit choice');
  });

  it('submits the facing of a rebooted robot', async () => {
    const api = await loadApi('https://api.test/api');
    reply(204);
    await api.submitRebootDirection('g1', 'WEST', 4);
    expect(lastCall().url).toBe('https://api.test/api/game/g1/choice');
    expect(lastCall().init).toMatchObject({
      method: 'POST',
      body: JSON.stringify({ direction: 'WEST', expectedRound: 4 }),
    });

    reply(409);
    await expect(api.submitRebootDirection('g1', 'NORTH')).rejects.toThrow('Failed to submit direction');
  });

  it('fetches the board state', async () => {
    const api = await loadApi('https://api.test/api');
    reply(200, { round: 3 });
    await expect(api.fetchBoardState('g1')).resolves.toEqual({ round: 3 });
    reply(403);
    await expect(api.fetchBoardState('g1')).rejects.toMatchObject({ status: 403 });
  });

  it('loads and validates the map catalog', async () => {
    const api = await loadApi();
    reply(200, [defaultMapLayout]);
    await expect(api.fetchMaps(new AbortController().signal)).resolves.toEqual([defaultMapLayout]);
    expect(lastCall().url).toBe('https://api.test/api/maps');

    reply(200, [defaultMapLayout]);
    await api.fetchMaps(undefined, 'room 1');
    expect(lastCall().url).toBe('https://api.test/api/games/room%201/maps');

    reply(200, [{ ...defaultMapLayout, name: '' }]);
    await expect(api.fetchMaps()).rejects.toThrow('Invalid map catalog.');
    reply(500);
    await expect(api.fetchMaps()).rejects.toThrow('Could not load maps.');
  });

  it('sends a private five-slot draft and round', async () => {
    const api = await loadApi('https://api.test/api');
    reply(204);
    await api.saveProgramDraft('g1', [null, 'MOVE_1', null, null, null], 2);
    expect(lastCall().url).toBe('https://api.test/api/game/g1/program-draft');
    expect(lastCall().init.headers.Authorization).toBe('Bearer jwt');
    expect(JSON.parse(lastCall().init.body as string)).toEqual({
      registers: [null, 'MOVE_1', null, null, null],
      expectedRound: 2,
    });
  });

  it('reports only the number of filled registers', async () => {
    const api = await loadApi('https://api.test/api');
    reply(204);

    await api.reportRegisterProgress('g1', 3, 2);

    expect(lastCall().url).toBe('https://api.test/api/game/g1/register-progress');
    expect(lastCall().init.method).toBe('PUT');
    expect(lastCall().init.headers.Authorization).toBe('Bearer jwt');
    expect(JSON.parse(lastCall().init.body as string)).toEqual({ filledRegisters: 3, expectedRound: 2 });
  });

  it('reports a count without a round', async () => {
    const api = await loadApi('https://api.test/api');
    reply(204);

    await api.reportRegisterProgress('g1', 0);

    expect(JSON.parse(lastCall().init.body as string)).toEqual({ filledRegisters: 0 });
  });

  it('fails when the server refuses the progress', async () => {
    const api = await loadApi('https://api.test/api');
    reply(409);

    await expect(api.reportRegisterProgress('g1', 2, 1)).rejects.toThrow('Failed to report register progress');
  });

  it('sends pause request, vote, ready, prolong, and early resume calls and surfaces failures', async () => {
    const api = await loadApi('https://api.test/api');

    reply(204);
    await api.requestGamePause('g1');
    expect(lastCall().url).toBe('https://api.test/api/game/g1/pause/request');
    expect(lastCall().init).toMatchObject({ method: 'POST', body: JSON.stringify({}) });

    reply(204);
    await api.requestGamePause('g1', 2_000_000_000_000);
    expect(lastCall().init).toMatchObject({ method: 'POST', body: JSON.stringify({ resumeAtEpochMs: 2_000_000_000_000 }) });

    reply(204);
    await api.submitPauseVote('g1', false);
    expect(lastCall().url).toBe('https://api.test/api/game/g1/pause/vote');
    expect(lastCall().init).toMatchObject({ method: 'POST', body: JSON.stringify({ approve: false }) });

    reply(204);
    await api.submitPauseResumeReady('g1', true);
    expect(lastCall().url).toBe('https://api.test/api/game/g1/pause/ready');
    expect(lastCall().init).toMatchObject({ method: 'POST', body: JSON.stringify({ ready: true }) });

    reply(204);
    await api.prolongGamePause('g1', 2_000_000_300_000);
    expect(lastCall().url).toBe('https://api.test/api/game/g1/pause/prolong');
    expect(lastCall().init).toMatchObject({ method: 'POST', body: JSON.stringify({ resumeAtEpochMs: 2_000_000_300_000 }) });

    reply(204);
    await api.resumeGameEarly('g1');
    expect(lastCall().url).toBe('https://api.test/api/game/g1/pause/resume-early');
    expect(lastCall().init.method).toBe('POST');

    reply(409);
    await expect(api.requestGamePause('g1')).rejects.toThrow('Failed to request pause');
    reply(409);
    await expect(api.submitPauseVote('g1', true)).rejects.toThrow('Failed to submit pause vote');
    reply(409);
    await expect(api.submitPauseResumeReady('g1', true)).rejects.toThrow('Failed to submit resume readiness');
    reply(400);
    await expect(api.prolongGamePause('g1', 123)).rejects.toThrow('Failed to prolong pause');
    reply(409);
    await expect(api.resumeGameEarly('g1')).rejects.toThrow('Failed to resume game early');
  });
});

it('starts the presented choice timer with authentication and reports a rejected request', async () => {
  const api = await loadApi('https://api.test/api');
  reply(204);
  await api.startChoiceTimer('room /1', 'choice /1');
  expect(lastCall().url).toBe('https://api.test/api/game/room%20%2F1/choice/choice%20%2F1/ready');
  expect(lastCall().init).toMatchObject({ method: 'POST', headers: { Authorization: 'Bearer jwt' } });
  expect(lastCall().init.signal).toBeInstanceOf(AbortSignal);

  reply(409);
  await expect(api.startChoiceTimer('room-1', 'choice-1')).rejects.toThrow('Could not start the choice timer');
});
