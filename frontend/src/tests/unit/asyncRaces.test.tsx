import { act, render, renderHook, screen } from '@testing-library/react';
import type * as GameApi from '../../features/game/api/gameApi';
import type * as RoomApi from '../../features/game/api/roomApi';
import { fetchBoardState, fetchMaps } from '../../features/game/api/gameApi';
import { fetchRoom, listPublicRooms, RoomRequestError, type JoinedRoom } from '../../features/game/api/roomApi';
import { useGameState } from '../../features/game/hooks/useGameState';
import { useMapCatalog } from '../../features/game/hooks/useMapCatalog';
import { useRoomSession } from '../../features/game/hooks/useRoomSession';
import { JoinBattlePage } from '../../features/game/pages/JoinBattlePage';
import type { BoardStateDto } from '../../features/game/types/GameStateDto';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../features/game/api/gameApi', async (original) => {
  const { createGameApiMock } = await import('../fixtures/gameStream');
  return { ...createGameApiMock(await original<typeof GameApi>()), fetchMaps: vi.fn() };
});
vi.mock('../../features/game/hooks/useGlobalSocket', async () => {
  const { createTestSocket } = await import('../fixtures/gameStream');
  const { client } = createTestSocket();
  return { useGlobalSocket: () => client };
});
vi.mock('../../features/game/api/roomApi', async (original) => ({
  ...(await original<typeof RoomApi>()),
  fetchRoom: vi.fn(),
  listPublicRooms: vi.fn(),
}));
vi.mock('@neondatabase/neon-js/auth', () => ({ createAuthClient: () => ({ getSession: vi.fn() }) }));

/** A promise the test settles by hand, to finish a request at an awkward moment. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const room: JoinedRoom = {
  gameId: 'g',
  roomCode: 'ABC234',
  playerId: 'me',
  hostPlayerId: 'me',
  status: 'WAITING',
  players: [{ playerId: 'me', playerName: 'Ada', avatarId: null }],
};

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.useRealTimers());

describe('responses that arrive after the screen closed are ignored', () => {
  it.each(['resolve', 'reject'] as const)('map catalog (%s)', async (outcome) => {
    const request = deferred<never[]>();
    vi.mocked(fetchMaps).mockReturnValue(request.promise);
    const { result, unmount } = renderHook(() => useMapCatalog());
    unmount();
    await act(async () => (outcome === 'resolve' ? request.resolve([]) : request.reject(new Error('late'))));
    expect(result.current).toMatchObject({ loading: true, error: '' });
  });

  it('board state', async () => {
    const request = deferred<BoardStateDto>();
    vi.mocked(fetchBoardState).mockReturnValue(request.promise);
    const { result, unmount } = renderHook(() => useGameState('g', true));
    unmount();
    await act(async () => request.resolve({ round: 9 } as BoardStateDto));
    expect(result.current.state).toBeNull();
  });

  it.each(['resolve', 'reject'] as const)('public room list (%s)', async (outcome) => {
    const request = deferred<never[]>();
    vi.mocked(listPublicRooms).mockReturnValue(request.promise);
    const { unmount } = render(
      <MemoryRouter>
        <JoinBattlePage username="Ada" room={null} onBack={vi.fn()} onJoined={vi.fn()} />
      </MemoryRouter>,
    );
    await act(async () => {});
    unmount();
    await act(async () => (outcome === 'resolve' ? request.resolve([]) : request.reject(new Error('late'))));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('useRoomSession', () => {
  function session(initialRoom = room) {
    return renderHook(() => useRoomSession({ initialRoom, onLeft: vi.fn() }));
  }

  it('skips polling while an action is running, and stops polling once closed', async () => {
    vi.useFakeTimers();
    vi.mocked(fetchRoom).mockResolvedValue(room);
    const { result, unmount } = session();
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(fetchRoom).toHaveBeenCalledTimes(1);

    const action = deferred<JoinedRoom>();
    act(() => void result.current.runAction(() => action.promise, vi.fn()));
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(fetchRoom).toHaveBeenCalledTimes(1);

    // A second action is refused while the first is pending.
    const second = vi.fn();
    await act(() => result.current.runAction(second, vi.fn()));
    expect(second).not.toHaveBeenCalled();

    await act(async () => action.reject(new RoomRequestError('gone', 404)));
    expect(result.current.closed).toBe(true);

    // Nothing more runs once the room is closed.
    await act(() => result.current.runAction(second, vi.fn()));
    expect(second).not.toHaveBeenCalled();
    unmount();
  });

  it('ignores a failed poll that an action has already overtaken', async () => {
    const poll = deferred<JoinedRoom>();
    vi.mocked(fetchRoom)
      .mockReturnValueOnce(poll.promise)
      .mockReturnValue(new Promise(() => {}));
    const { result } = session();

    await act(() => result.current.runAction(async () => ({ ...room, roomCode: 'NEW234' }), vi.fn()));
    await act(async () => poll.reject(new Error('offline')));

    expect(result.current.error).toBe('');
    expect(result.current.room.roomCode).toBe('NEW234');
  });

  it('does not schedule another poll after unmounting mid-request', async () => {
    vi.useFakeTimers();
    const poll = deferred<JoinedRoom>();
    vi.mocked(fetchRoom).mockReturnValueOnce(poll.promise);
    const { unmount } = session();
    unmount();
    await act(async () => poll.resolve(room));
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(fetchRoom).toHaveBeenCalledTimes(1);
  });
});
