import { act, renderHook, waitFor } from '@testing-library/react';
import type * as RoomApi from '../../features/game/api/roomApi';
import {
  createRoom,
  fetchActiveRoom,
  leaveRoom,
  RoomRequestError,
  selectRobot,
  setRoomVisibility,
  startRoom,
  updateRoomSetup,
  type CreatedRoom,
  type JoinedRoom,
} from '../../features/game/api/roomApi';
import { fetchMyProfile } from '../../features/game/api/profileApi';
import { useRoomSetup } from '../../features/game/hooks/useRoomSetup';
import { useRoomManager } from '../../features/game/hooks/useRoomManager';
import type { useRoomSession } from '../../features/game/hooks/useRoomSession';

vi.mock('../../features/game/api/roomApi', async (original) => ({
  ...(await original<typeof RoomApi>()),
  createRoom: vi.fn(),
  fetchActiveRoom: vi.fn(),
  leaveRoom: vi.fn(),
  selectRobot: vi.fn(),
  setRoomVisibility: vi.fn(),
  startRoom: vi.fn(),
  updateRoomSetup: vi.fn(),
}));
vi.mock('../../features/game/api/profileApi', () => ({ fetchMyProfile: vi.fn() }));
vi.mock('@neondatabase/neon-js/auth', () => ({ createAuthClient: () => ({ getSession: vi.fn() }) }));

const room: JoinedRoom = {
  gameId: 'g1',
  roomCode: 'ABCDEF',
  playerId: 'host',
  hostPlayerId: 'host',
  status: 'WAITING',
  mapId: 'm1',
  publicRoom: false,
  maxPlayers: 2,
  players: [
    { playerId: 'host', playerName: 'Ada', avatarId: 1, startPosition: { x: 0, y: 0 } },
    { playerId: 'guest', playerName: 'Bob', avatarId: 2, startPosition: { x: 1, y: 0 } },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  vi.mocked(fetchActiveRoom).mockResolvedValue(null);
  vi.mocked(fetchMyProfile).mockResolvedValue({ favouriteRobot: null, avatarId: null, bio: null });
});

describe('useRoomSetup', () => {
  /** A session whose runAction runs the action and routes failures to onError, like the real hook. */
  function session(current: JoinedRoom) {
    const fake = {
      room: current,
      setError: vi.fn(),
      runAction: vi.fn(async (action: () => Promise<unknown>, onError: (cause: unknown) => void) => {
        try {
          await action();
        } catch (cause) {
          onError(cause);
        }
      }),
    };
    return fake as typeof fake & ReturnType<typeof useRoomSession>;
  }

  it('describes the current player and the robots others have taken', () => {
    const { result } = renderHook(() => useRoomSetup(session(room)));
    expect(result.current).toMatchObject({ isHost: true, selectedAvatarId: 1, takenAvatarIds: [2], startBlockReason: null });
  });

  it('requires a host and at least two players even for a confirmed start', async () => {
    const asGuest = session({ ...room, playerId: 'guest' });
    await renderHook(() => useRoomSetup(asGuest)).result.current.start(true);
    const blocked = session({ ...room, players: [room.players[0]] });
    await renderHook(() => useRoomSetup(blocked)).result.current.start(true);
    expect(startRoom).not.toHaveBeenCalled();

    const ready = session(room);
    vi.mocked(startRoom).mockRejectedValue(new Error('nope'));
    await renderHook(() => useRoomSetup(ready)).result.current.start();
    expect(startRoom).toHaveBeenCalledWith(room);
    expect(ready.setError).toHaveBeenCalledWith('Could not start. Please try again.');
  });

  it('changes visibility only when it actually changes', async () => {
    const current = session(room);
    const { result } = renderHook(() => useRoomSetup(current));

    await result.current.changeVisibility(false);
    expect(setRoomVisibility).not.toHaveBeenCalled();

    vi.mocked(setRoomVisibility).mockRejectedValue(new Error('nope'));
    await result.current.changeVisibility(true);
    expect(setRoomVisibility).toHaveBeenCalledWith(room, true);
    expect(current.setError).toHaveBeenCalledWith('Could not change room visibility. Please try again.');
  });

  it.each([
    [new RoomRequestError('taken', 409), 'That robot has already been selected.'],
    [new Error('offline'), 'Could not select robot. Please try again.'],
  ])('explains a failed robot choice (%s)', async (cause, message) => {
    const current = session(room);
    vi.mocked(selectRobot).mockRejectedValue(cause);
    await renderHook(() => useRoomSetup(current)).result.current.chooseRobot(3);
    expect(selectRobot).toHaveBeenCalledWith(room, 3);
    expect(current.setError).toHaveBeenCalledWith(message);
  });

  it.each([
    [
      new RoomRequestError('conflict', 409),
      'The tile is taken or the setup changed. Choose an available tile after the room refreshes.',
    ],
    [new Error('offline'), 'Could not update your selection. Please try again.'],
  ])('explains a failed map or tile change (%s)', async (cause, message) => {
    vi.mocked(updateRoomSetup).mockRejectedValue(cause);
    const { result } = renderHook(() => useRoomSetup(session(room)));

    await act(() => result.current.updateSetup('start-tile', { mapId: 'm1', position: { x: 2, y: 0 } }));
    expect(updateRoomSetup).toHaveBeenCalledWith(room, 'start-tile', { mapId: 'm1', position: { x: 2, y: 0 } });
    expect(result.current.setupError).toBe(message);
  });
});

describe('useRoomManager', () => {
  const created: CreatedRoom = { ...room, players: [room.players[0]], status: 'WAITING' };
  const started: JoinedRoom = { ...created, status: 'STARTED' };

  function manager(username = 'Ada', pathname = '/main-menu') {
    const navigate = vi.fn();
    const hook = renderHook((props: { pathname: string }) => useRoomManager({ username, pathname: props.pathname, navigate }), {
      initialProps: { pathname },
    });
    return { ...hook, navigate };
  }

  it('starts a solo training game once, even if asked twice', async () => {
    vi.mocked(createRoom).mockResolvedValue(created);
    vi.mocked(startRoom).mockResolvedValue(started);
    const { result, navigate } = manager();

    await act(() => Promise.all([result.current.startSoloGame(), result.current.startSoloGame()]));
    expect(createRoom).toHaveBeenCalledTimes(1);
    expect(createRoom).toHaveBeenCalledWith('Ada', true);
    expect(navigate).toHaveBeenCalledWith('/game');
    expect(result.current.activeRoom).toEqual(started);

    // A running solo game is reused.
    await act(() => result.current.startSoloGame());
    expect(createRoom).toHaveBeenCalledTimes(1);
  });

  it('trains with my favourite robot from my profile', async () => {
    const withRobot: JoinedRoom = { ...created, players: [{ ...created.players[0], avatarId: 4 }] };
    vi.mocked(fetchMyProfile).mockResolvedValue({ favouriteRobot: 4, avatarId: null, bio: null });
    vi.mocked(createRoom).mockResolvedValue(created);
    vi.mocked(selectRobot).mockResolvedValue(withRobot);
    vi.mocked(startRoom).mockResolvedValue({ ...withRobot, status: 'STARTED' });
    const { result } = manager();

    await act(() => result.current.startSoloGame());

    expect(selectRobot).toHaveBeenCalledWith(created, 4);
    expect(startRoom).toHaveBeenCalledWith(withRobot);
    expect(result.current.activeRoom?.status).toBe('STARTED');
  });

  it('keeps the default robot in training when my profile has no favourite robot', async () => {
    vi.mocked(createRoom).mockResolvedValue(created);
    vi.mocked(startRoom).mockResolvedValue(started);
    const { result } = manager();

    await act(() => result.current.startSoloGame());

    expect(selectRobot).not.toHaveBeenCalled();
    expect(startRoom).toHaveBeenCalledWith(created);
  });

  it('still starts training when my profile cannot be loaded', async () => {
    vi.mocked(fetchMyProfile).mockRejectedValue(new Error('offline'));
    vi.mocked(createRoom).mockResolvedValue(created);
    vi.mocked(startRoom).mockResolvedValue(started);
    const { result } = manager();

    await act(() => result.current.startSoloGame());

    expect(selectRobot).not.toHaveBeenCalled();
    expect(result.current.activeRoom).toEqual(started);
    expect(result.current.soloError).toBe('');
  });

  it('still starts training when the favourite robot cannot be selected', async () => {
    vi.mocked(fetchMyProfile).mockResolvedValue({ favouriteRobot: 4, avatarId: null, bio: null });
    vi.mocked(createRoom).mockResolvedValue(created);
    vi.mocked(selectRobot).mockRejectedValue(new Error('nope'));
    vi.mocked(startRoom).mockResolvedValue(started);
    const { result } = manager();

    await act(() => result.current.startSoloGame());

    expect(startRoom).toHaveBeenCalledWith(created);
    expect(result.current.activeRoom).toEqual(started);
    expect(result.current.soloError).toBe('');
  });

  it('cleans up a half-created solo room when starting fails', async () => {
    vi.mocked(createRoom).mockResolvedValue(created);
    vi.mocked(startRoom).mockRejectedValue(new Error('boom'));
    vi.mocked(leaveRoom).mockRejectedValue(new Error('also boom'));
    const { result } = manager();

    await act(() => result.current.startSoloGame());
    expect(leaveRoom).toHaveBeenCalledWith(created);
    expect(result.current.soloError).toBe('Could not start the game. Please try again.');
    expect(result.current.isStartingSolo).toBe(false);
  });

  it('reports a solo game that could not even be created', async () => {
    vi.mocked(createRoom).mockRejectedValue(new Error('boom'));
    const { result } = manager();
    await act(() => result.current.startSoloGame());
    expect(leaveRoom).not.toHaveBeenCalled();
    expect(result.current.soloError).toBe('Could not start the game. Please try again.');
  });

  it('does nothing for a player without a name', async () => {
    const { result, navigate } = manager('');
    await act(() => result.current.startSoloGame());
    await act(() => result.current.createHostRoom(4));
    expect(navigate).not.toHaveBeenCalled();
    expect(createRoom).not.toHaveBeenCalled();
  });

  it('hosts a battle room once and reports failures', async () => {
    vi.mocked(createRoom).mockRejectedValueOnce(new Error('boom')).mockResolvedValue(created);
    const { result, navigate } = manager();

    act(() => result.current.hostBattle());
    expect(navigate).toHaveBeenCalledWith('/host-battle');
    expect(createRoom).not.toHaveBeenCalled();

    await act(() => result.current.createHostRoom(4));
    expect(createRoom).toHaveBeenCalledWith('Ada', false, 4);
    expect(result.current.roomError).toBe('Could not create a room. Please try again.');

    await act(() => Promise.all([result.current.createHostRoom(4), result.current.createHostRoom(4)]));
    expect(result.current.hostRoom).toEqual(created);
    await act(() => result.current.createHostRoom(4));
    expect(createRoom).toHaveBeenCalledTimes(2);
  });

  it('leaves the active room when the player navigates away from it', async () => {
    vi.mocked(createRoom).mockResolvedValue(created);
    vi.mocked(leaveRoom).mockRejectedValue(new Error('offline'));
    const { result, rerender } = manager('Ada', '/host-battle');
    await act(() => result.current.createHostRoom(6));

    rerender({ pathname: '/main-menu' });
    await waitFor(() => expect(result.current.activeRoom).toBeNull());
    expect(leaveRoom).toHaveBeenCalledWith(created);
  });

  it('leaves the room in the background when the tab is closed', async () => {
    vi.mocked(createRoom).mockResolvedValue(created);
    vi.mocked(leaveRoom).mockRejectedValue(new Error('offline'));
    const { result, unmount } = manager('Ada', '/host-battle');
    await act(() => result.current.createHostRoom(6));

    window.dispatchEvent(new Event('pagehide'));
    expect(leaveRoom).toHaveBeenCalledWith(created, { keepalive: true });
    unmount();
  });

  it('leaves explicitly, tolerating server errors, and returns to the menu', async () => {
    vi.mocked(createRoom).mockResolvedValue(created);
    vi.mocked(leaveRoom).mockRejectedValue(new Error('offline'));
    const { result, navigate } = manager('Ada', '/host-battle');

    await act(() => result.current.leaveActiveRoom());
    expect(leaveRoom).not.toHaveBeenCalled();

    await act(() => result.current.createHostRoom(6));
    await act(() => result.current.leaveActiveRoom());
    expect(leaveRoom).toHaveBeenCalledWith(created);
    expect(result.current.activeRoom).toBeNull();

    const guestRoom = { ...room, playerId: 'guest' };
    act(() => result.current.joinPublicRoom(guestRoom));
    expect(result.current.joinedRoom).toEqual(guestRoom);
    expect(navigate).toHaveBeenCalledWith('/join-battle');
    act(() => result.current.returnToMenu());
    expect(result.current.activeRoom).toBeNull();
    expect(navigate).toHaveBeenLastCalledWith('/main-menu');
  });

  it('restores a started room from localStorage, redirects to /game, and keeps the room on pagehide', () => {
    const startedGuest: JoinedRoom = { ...room, playerId: 'guest', status: 'STARTED' };
    localStorage.setItem('roborally.activeRoom', JSON.stringify(startedGuest));

    const { result, navigate, unmount } = manager('Bob', '/main-menu');
    expect(result.current.joinedRoom).toEqual(startedGuest);
    expect(result.current.activeRoom).toEqual(startedGuest);
    expect(navigate).toHaveBeenCalledWith('/game', { replace: true });

    window.dispatchEvent(new Event('pagehide'));
    expect(leaveRoom).not.toHaveBeenCalled();
    unmount();

    // Invalid JSON in localStorage is cleaned up safely.
    localStorage.setItem('roborally.activeRoom', '{corrupt');
    const recovered = manager('Ada', '/main-menu');
    expect(recovered.result.current.activeRoom).toBeNull();
    expect(localStorage.getItem('roborally.activeRoom')).toBeNull();
  });

  it('reopens a started public match directly and a waiting hosted room in its setup screen', () => {
    const { result, navigate } = manager('Ada', '/start-platform');
    const startedGuest: JoinedRoom = { ...room, playerId: 'guest', status: 'STARTED' };

    act(() => result.current.joinPublicRoom(startedGuest));
    expect(result.current.activeRoom).toEqual(startedGuest);
    expect(navigate).toHaveBeenLastCalledWith('/game');

    act(() => result.current.joinPublicRoom(created));
    expect(result.current.activeRoom).toEqual(created);
    expect(navigate).toHaveBeenLastCalledWith('/host-battle');
  });

  it('keeps an ongoing started game alive when stepping away, allows hosting a new room, rejoining, or quitting', async () => {
    const startedHost: JoinedRoom = { ...room, status: 'STARTED' };
    const { result, navigate, rerender } = manager('Ada', '/game');

    act(() => result.current.joinPublicRoom(startedHost));
    expect(result.current.rejoinRoom).toEqual(startedHost);

    // Stepping away to menu does NOT call leaveRoom and moves the started room into rejoinRoom so Host/Join stay clean.
    act(() => result.current.stepAwayToMenu());
    rerender({ pathname: '/main-menu' });
    expect(leaveRoom).not.toHaveBeenCalled();
    expect(result.current.hostRoom).toBeNull();
    expect(result.current.rejoinRoom).toEqual(startedHost);
    expect(navigate).toHaveBeenLastCalledWith('/main-menu');

    // Rejoining restores activeRoom and returns to /game.
    act(() => result.current.rejoinActiveGame());
    expect(result.current.activeRoom).toEqual(startedHost);
    expect(navigate).toHaveBeenLastCalledWith('/game');

    // Quitting explicitly leaves the started room and clears state.
    vi.mocked(leaveRoom).mockResolvedValueOnce(undefined);
    await act(() => result.current.quitActiveGame());
    expect(leaveRoom).toHaveBeenCalledWith(startedHost);
    expect(result.current.activeRoom).toBeNull();
    expect(result.current.rejoinRoom).toBeNull();

    // Stepping away from a started game still allows creating a new hosted lobby.
    act(() => result.current.joinPublicRoom(startedHost));
    act(() => result.current.stepAwayToMenu());
    vi.mocked(createRoom).mockResolvedValueOnce(created);
    await act(() => result.current.createHostRoom(6));
    expect(createRoom).toHaveBeenCalledWith('Ada', false, 6);
    expect(result.current.hostRoom).toEqual(created);
  });

  it('discovers an ongoing started game from the server on /main-menu when localStorage is empty', async () => {
    const startedGuest: JoinedRoom = { ...room, playerId: 'guest', status: 'STARTED' };
    vi.mocked(fetchActiveRoom).mockResolvedValueOnce(startedGuest);

    const { result, navigate } = manager('Bob', '/main-menu');
    await waitFor(() => expect(result.current.rejoinRoom).toEqual(startedGuest));
    expect(navigate).not.toHaveBeenCalled();

    act(() => result.current.rejoinActiveGame());
    expect(result.current.joinedRoom).toEqual(startedGuest);
    expect(navigate).toHaveBeenCalledWith('/game');
  });
});
