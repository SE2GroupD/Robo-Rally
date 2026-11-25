const getSession = vi.fn();
vi.mock('@neondatabase/neon-js/auth', () => ({ createAuthClient: () => ({ getSession }) }));

const fetchMock = vi.fn();

/** The API client reads VITE_API_BASE_URL once at import, so each test imports a fresh copy. */
async function loadApi(baseUrl = 'https://api.test/api/') {
  vi.resetModules();
  vi.stubEnv('VITE_API_BASE_URL', baseUrl);
  return import('../../features/game/api/profileApi');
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

describe('profileApi', () => {
  it('loads my profile with the sign-in token', async () => {
    const { fetchMyProfile } = await loadApi();
    reply(200, { favouriteRobot: 2, avatarId: 5, bio: 'Hi' });

    expect(await fetchMyProfile()).toEqual({ favouriteRobot: 2, avatarId: 5, bio: 'Hi' });
    expect(lastCall().url).toBe('https://api.test/api/profile');
    expect(lastCall().init.headers.Authorization).toBe('Bearer jwt');
  });

  it('treats missing fields as empty', async () => {
    const { fetchMyProfile } = await loadApi();
    reply(200, {});

    expect(await fetchMyProfile()).toEqual({ favouriteRobot: null, avatarId: null, bio: null });
  });

  it('loads another player by id', async () => {
    const { fetchPlayerProfile } = await loadApi();
    reply(200, { favouriteRobot: 1, avatarId: null, bio: null });

    await fetchPlayerProfile('a/b');

    expect(lastCall().url).toBe('https://api.test/api/profile/a%2Fb');
  });

  it('reports a profile that cannot be loaded', async () => {
    const { fetchMyProfile, fetchPlayerProfile } = await loadApi();
    reply(500);
    await expect(fetchMyProfile()).rejects.toThrow('Could not load your profile');
    reply(500);
    await expect(fetchPlayerProfile('p2')).rejects.toThrow('Could not load this profile');
  });

  it('saves the whole profile', async () => {
    const { saveMyProfile } = await loadApi();
    reply(200, { favouriteRobot: 3, avatarId: null, bio: 'New' });

    const saved = await saveMyProfile({ favouriteRobot: 3, avatarId: null, bio: 'New' });

    expect(saved.bio).toBe('New');
    expect(lastCall().init.method).toBe('PUT');
    expect(JSON.parse(lastCall().init.body as string)).toEqual({ favouriteRobot: 3, avatarId: null, bio: 'New' });
  });

  it('passes on the reason when the server refuses the profile', async () => {
    const { saveMyProfile, ProfileRejectedError } = await loadApi();
    reply(400, { error: 'INVALID_PROFILE', message: 'The bio can have at most 200 characters. Yours has 201.' });

    const result = saveMyProfile({ favouriteRobot: null, avatarId: null, bio: 'x' });

    await expect(result).rejects.toThrow('at most 200 characters');
    reply(400, { error: 'INVALID_PROFILE', message: 'Nope' });
    await expect(saveMyProfile({ favouriteRobot: null, avatarId: null, bio: 'x' })).rejects.toBeInstanceOf(ProfileRejectedError);
  });

  it('reports a failed save without a reason', async () => {
    const { saveMyProfile } = await loadApi();
    reply(500);

    await expect(saveMyProfile({ favouriteRobot: null, avatarId: null, bio: null })).rejects.toThrow(
      'Could not save your profile',
    );
  });

  it('is unavailable without an API address', async () => {
    const { fetchMyProfile } = await loadApi('');

    await expect(fetchMyProfile()).rejects.toThrow('Profile service is unavailable');
  });
});
