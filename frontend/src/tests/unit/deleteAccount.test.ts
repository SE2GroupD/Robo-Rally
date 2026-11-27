const getSession = vi.fn();
vi.mock('../../features/auth/lib/neon', () => ({ neon: { getSession } }));

const fetchMock = vi.fn();

/** deleteAccount reads VITE_API_BASE_URL once at import, so each test imports a fresh copy. */
async function loadApi(baseUrl = 'https://api.test/api/') {
  vi.resetModules();
  vi.stubEnv('VITE_API_BASE_URL', baseUrl);
  return import('../../features/auth/api/deleteAccount');
}

beforeEach(() => {
  fetchMock.mockReset();
  getSession.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  getSession.mockResolvedValue({ data: { session: { token: 'jwt' } } });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('deleteAccount', () => {
  it('asks the backend to delete my account with my sign-in token', async () => {
    const { deleteAccount } = await loadApi();
    fetchMock.mockResolvedValueOnce({ ok: true, status: 204 });

    expect(await deleteAccount()).toBeNull();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.test/api/account');
    expect(init.method).toBe('DELETE');
    expect(init.headers.Authorization).toBe('Bearer jwt');
  });

  it('explains when the server refuses', async () => {
    const { deleteAccount } = await loadApi();
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500 });

    expect(await deleteAccount()).toBe('Unable to delete your account. Please try again.');
  });

  it('explains when the server cannot be reached', async () => {
    const { deleteAccount } = await loadApi();
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    expect(await deleteAccount()).toBe('Unable to reach the server. Please try again.');
  });

  it('asks me to log in again when there is no session, without calling the server', async () => {
    const { deleteAccount } = await loadApi();
    getSession.mockResolvedValue({ data: null });

    expect(await deleteAccount()).toBe('Your session has expired. Please log in again.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('is unavailable when no backend address is configured', async () => {
    const { deleteAccount } = await loadApi('');

    expect(await deleteAccount()).toBe('Account deletion is unavailable. Please try again later.');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
