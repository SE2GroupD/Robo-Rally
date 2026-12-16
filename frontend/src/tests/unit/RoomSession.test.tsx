import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { HostBattlePage } from '../../features/game/pages/HostBattlePage';
import { JoinBattlePage } from '../../features/game/pages/JoinBattlePage';
import { useState } from 'react';
import type * as GameApi from '../../features/game/api/gameApi';
import type * as RoomApi from '../../features/game/api/roomApi';
import { act, render, renderHook, screen, waitFor, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomSession } from '../../features/game/components/room/RoomSession';
import { useRoomSession } from '../../features/game/hooks/useRoomSession';
import { fetchBoardState } from '../../features/game/api/gameApi';
import {
  fetchRoom,
  IncompleteSelectionsError,
  startRoom,
  setRoomVisibility,
  setDeckOptions,
  selectRobot,
  leaveRoom,
  RoomRequestError,
  type JoinedRoom,
} from '../../features/game/api/roomApi';
import type { BoardStateDto } from '../../features/game/types/GameStateDto';
import { roomSocket } from '../fixtures/gameStream';

vi.mock('../../features/game/api/gameApi', async (original) => {
  const { createGameApiMock } = await import('../fixtures/gameStream');
  return { ...createGameApiMock(await original<typeof GameApi>()) };
});
vi.mock('../../features/game/hooks/useGlobalSocket', async () => {
  const { createTestSocket, roomSocket: announcer } = await import('../fixtures/gameStream');
  const { client, emitTo } = createTestSocket();
  announcer.announceRoomUpdate = () => emitTo('/room-updated', { gameId: 'game-1' });
  return { useGlobalSocket: () => client };
});
vi.mock('../../features/game/api/roomApi', async (original) => ({
  ...(await original<typeof RoomApi>()),
  fetchRoom: vi.fn(),
  startRoom: vi.fn(),
  setRoomVisibility: vi.fn(),
  setDeckOptions: vi.fn(),
  selectRobot: vi.fn(),
  leaveRoom: vi.fn(),
}));

vi.mock('../../features/game/components/map/Map', () => ({
  Map: () => <div>Game board</div>,
}));

vi.mock('../../features/game/components/programming/ProgrammingPhase', () => ({
  ProgrammingPhase: ({ roomId, round }: { roomId: string; round: number | null }) => <div>{`${roomId}/round-${round}`}</div>,
}));

vi.mock('@neondatabase/neon-js/auth', () => ({
  createAuthClient: () => ({
    getSession: vi.fn().mockResolvedValue({
      data: { session: { token: 'mock-jwt-token' } },
      error: null,
    }),
  }),
}));

const host: JoinedRoom = {
  gameId: 'game-1',
  roomCode: 'ABC234',
  playerId: 'host-1',
  hostPlayerId: 'host-1',
  status: 'WAITING',
  maxPlayers: 2,
  players: [{ playerId: 'host-1', playerName: 'Host', avatarId: null }],
};

const readyRoom: JoinedRoom = {
  gameId: 'game-1',
  roomCode: 'ABC234',
  playerId: 'host-1',
  hostPlayerId: 'host-1',
  status: 'WAITING',
  maxPlayers: 2,
  players: [
    { playerId: 'host-1', playerName: 'Host', avatarId: 1, startPosition: { x: 0, y: 1 } },
    { playerId: 'guest-1', playerName: 'Friend', avatarId: 2, startPosition: { x: 0, y: 2 } },
  ],
};

const boardState: BoardStateDto = {
  winner: null,
  gameId: 'game-1',
  width: 12,
  height: 12,
  robots: [],
  tiles: [],
  round: 1,
  lockedInPlayerIds: [],
  checkpointProgress: [{ playerId: 'host-1', nextCheckpoint: 1, completedCheckpoints: [] }],
  totalCheckpoints: 4,
  lastResolution: null,
  pendingChoices: [],
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchRoom).mockResolvedValue(host);
  vi.mocked(fetchBoardState).mockResolvedValue(boardState);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('room lifecycle', () => {
  it('updates a guest start tile after a missed room notification', async () => {
    vi.useFakeTimers();
    const waiting = {
      ...readyRoom,
      players: readyRoom.players.map((player) => (player.playerId === 'guest-1' ? { ...player, startPosition: null } : player)),
    };
    vi.mocked(fetchRoom).mockResolvedValueOnce(waiting).mockResolvedValue(readyRoom);
    const { result } = renderHook(() => useRoomSession({ initialRoom: waiting, onLeft: vi.fn() }));
    await act(async () => {});
    expect(result.current.room.players[1].startPosition).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(result.current.room.players[1].startPosition).toEqual({ x: 0, y: 2 });
  });
  it('periodically reconciles the room and responds to updates without starting duplicate polling', async () => {
    vi.useFakeTimers();

    vi.mocked(fetchRoom).mockImplementation(async () => {
      // Bound a regression's immediate loop so the test fails instead of hanging.
      if (vi.mocked(fetchRoom).mock.calls.length > 5) return new Promise(() => {});

      return { ...host, players: [...host.players] };
    });

    function StatefulLobby() {
      const [room, setRoom] = useState(host);

      return <RoomSession initialRoom={room} onLeft={() => {}} onRoomChange={(updated) => setRoom(updated)} />;
    }

    const { unmount } = render(<StatefulLobby />);

    await act(async () => {});
    expect(fetchRoom).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(fetchRoom).toHaveBeenCalledTimes(3);

    await act(async () => roomSocket.announceRoomUpdate());
    expect(fetchRoom).toHaveBeenCalledTimes(4);

    const signal = vi.mocked(fetchRoom).mock.calls[3][1];
    unmount();
    expect(signal?.aborted).toBe(true);

    await act(async () => roomSocket.announceRoomUpdate());
    expect(fetchRoom).toHaveBeenCalledTimes(4);
  });

  it('gives the host a Game settings panel to turn the Worm and Trojan Horse on, both off by default', async () => {
    const user = userEvent.setup();
    vi.mocked(setDeckOptions).mockImplementation(async (room, options) => ({ ...room, ...options }));
    render(<RoomSession initialRoom={host} onLeft={vi.fn()} />);
    const panel = screen.getByRole('region', { name: 'Game settings' });
    expect(within(panel).getByRole('heading', { name: 'Game settings' })).toBeInTheDocument();
    const worm = within(panel).getByRole('checkbox', { name: 'Worm card in starting decks' });
    const trojan = within(panel).getByRole('checkbox', { name: 'Trojan Horse card in starting decks' });
    expect(worm).not.toBeChecked();
    expect(trojan).not.toBeChecked();

    await user.click(worm);
    await waitFor(() => expect(worm).toBeChecked());
    expect(setDeckOptions).toHaveBeenLastCalledWith(expect.anything(), {
      wormInStartingDecks: true,
      trojanHorseInStartingDecks: false,
    });

    await user.click(trojan);
    await waitFor(() => expect(trojan).toBeChecked());
    expect(setDeckOptions).toHaveBeenLastCalledWith(expect.anything(), {
      wormInStartingDecks: true,
      trojanHorseInStartingDecks: true,
    });

    await user.click(worm);
    await waitFor(() => expect(worm).not.toBeChecked());
    expect(setDeckOptions).toHaveBeenLastCalledWith(expect.anything(), {
      wormInStartingDecks: false,
      trojanHorseInStartingDecks: true,
    });
  });

  it('shows the host what the server already has and puts the choice back when it cannot be saved', async () => {
    const user = userEvent.setup();
    const withWorm = { ...host, wormInStartingDecks: true };
    vi.mocked(fetchRoom).mockResolvedValue(withWorm);
    vi.mocked(setDeckOptions).mockRejectedValue(new RoomRequestError('conflict', 409));
    render(<RoomSession initialRoom={withWorm} onLeft={vi.fn()} />);
    const trojan = screen.getByRole('checkbox', { name: 'Trojan Horse card in starting decks' });
    expect(screen.getByRole('checkbox', { name: 'Worm card in starting decks' })).toBeChecked();

    await user.click(trojan);
    expect((await screen.findAllByRole('alert')).map((alert) => alert.textContent).join(' ')).toContain(
      'Could not change the damage cards',
    );
    expect(trojan).not.toBeChecked();
  });

  it('keeps the choices locked while another room change is pending', async () => {
    const user = userEvent.setup();
    let finish!: (room: JoinedRoom) => void;
    vi.mocked(setRoomVisibility).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    render(<RoomSession initialRoom={host} onLeft={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Public' }));
    expect(screen.getByRole('checkbox', { name: 'Worm card in starting decks' })).toBeDisabled();
    await act(async () => finish({ ...host, publicRoom: true }));
    expect(screen.getByRole('checkbox', { name: 'Worm card in starting decks' })).toBeEnabled();
  });

  describe('as a guest', () => {
    const guestView = (options: Partial<JoinedRoom> = {}): JoinedRoom => ({
      ...host,
      ...options,
      playerId: 'guest-1',
      players: [...host.players, { playerId: 'guest-1', playerName: 'Guest', avatarId: null }],
    });

    it('sees no Game settings when the decks hold no extra damage card', async () => {
      vi.mocked(fetchRoom).mockResolvedValue(guestView());
      render(<RoomSession initialRoom={guestView()} onLeft={vi.fn()} />);
      expect(await screen.findByText('Guest')).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Game settings' })).not.toBeInTheDocument();
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    });

    it.each([
      [{ wormInStartingDecks: true }, [true, false]],
      [{ trojanHorseInStartingDecks: true }, [false, true]],
      [{ wormInStartingDecks: true, trojanHorseInStartingDecks: true }, [true, true]],
    ])("sees the host's choices in a read-only Game settings panel (%o)", async (options, [worm, trojan]) => {
      vi.mocked(fetchRoom).mockResolvedValue(guestView(options));
      render(<RoomSession initialRoom={guestView(options)} onLeft={vi.fn()} />);
      const panel = await screen.findByRole('region', { name: 'Game settings' });
      const wormBox = within(panel).getByRole('checkbox', { name: 'Worm card in starting decks' });
      const trojanBox = within(panel).getByRole('checkbox', { name: 'Trojan Horse card in starting decks' });
      expect(wormBox.matches(':checked')).toBe(worm);
      expect(trojanBox.matches(':checked')).toBe(trojan);
      expect(wormBox).toBeDisabled();
      expect(trojanBox).toBeDisabled();
      expect(setDeckOptions).not.toHaveBeenCalled();
    });
  });

  it('refreshes the host player list and aborts polling on unmount', async () => {
    vi.mocked(fetchRoom).mockResolvedValue({
      ...host,
      players: [...host.players, { playerId: 'guest', playerName: 'Friend', avatarId: null }],
    });

    const { unmount } = render(<RoomSession initialRoom={host} onLeft={vi.fn()} />);

    expect(await screen.findByText('Friend')).toBeInTheDocument();

    const signal = vi.mocked(fetchRoom).mock.calls[0][1];
    unmount();

    expect(signal.aborted).toBe(true);
  });

  it('starts a ready match and reports the started room without rendering gameplay', async () => {
    const started = { ...readyRoom, status: 'STARTED' as const };
    vi.mocked(fetchRoom).mockResolvedValue(readyRoom);
    const onRoomChange = vi.fn();
    vi.mocked(startRoom).mockResolvedValue(started);
    render(<RoomSession initialRoom={readyRoom} onLeft={vi.fn()} onRoomChange={onRoomChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Start Battle' }));
    await waitFor(() => expect(onRoomChange).toHaveBeenCalledWith(started));
    expect(startRoom).toHaveBeenCalledWith(readyRoom);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetchBoardState).not.toHaveBeenCalled();
    expect(screen.queryByText('Game board')).not.toBeInTheDocument();
  });

  it('disables Start Battle and explains when fewer than 2 players are present', async () => {
    render(<RoomSession initialRoom={host} onLeft={vi.fn()} />);

    expect(screen.getByText('Waiting for 1 more player to join (1/2 players).')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Battle' })).toBeDisabled();
    expect(screen.getByText('No robot')).toBeInTheDocument();
    expect(screen.getByText('No tile')).toBeInTheDocument();
    expect(screen.getByText('Not ready')).toBeInTheDocument();
  });

  it('lets the host start below the player limit once everyone is ready', async () => {
    render(<RoomSession initialRoom={{ ...readyRoom, maxPlayers: 3 }} onLeft={vi.fn()} />);

    expect(screen.getByText('All pilots are ready. Start when you are.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Battle' })).toBeEnabled();
  });

  it('can cancel, reopen and confirm a start when the host and guest each have a partial selection', async () => {
    const unreadyRoom: JoinedRoom = {
      ...host,
      players: [
        { playerId: 'host-1', playerName: 'Host', avatarId: 1, startPosition: null },
        { playerId: 'guest-1', playerName: 'Alice', avatarId: null, startPosition: { x: 0, y: 1 } },
      ],
    };
    vi.mocked(fetchRoom).mockResolvedValue(unreadyRoom);

    render(<RoomSession initialRoom={unreadyRoom} onLeft={vi.fn()} />);

    const launch = screen.getByRole('button', { name: 'Start Battle' });
    await userEvent.click(launch);
    const dialog = screen.getByRole('dialog', {
      name: 'Are you sure you want to start the game now? Not all players have selected a robot and a start tile.',
    });
    expect(startRoom).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: "Cancel, don't start yet" }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(launch).toHaveFocus();
    expect(screen.getAllByText('No tile')).toHaveLength(1);
    expect(screen.getAllByText('No robot')).toHaveLength(1);
    expect(startRoom).not.toHaveBeenCalled();

    await userEvent.click(launch);
    vi.mocked(startRoom).mockRejectedValueOnce(new RoomRequestError('Conflict', 409));
    await userEvent.click(screen.getByRole('button', { name: 'Yes, start the game' }));
    expect(startRoom).toHaveBeenCalledExactlyOnceWith(unreadyRoom, true);
    expect(await screen.findByText('Could not start. Please try again.')).toBeInTheDocument();
    expect(launch).toBeEnabled();
  });

  it('refreshes a stale ready lobby and asks before assigning a newly missing selection', async () => {
    const belowLimit = { ...readyRoom, maxPlayers: 4 };
    const incomplete = { ...belowLimit, players: [belowLimit.players[0], { ...belowLimit.players[1], startPosition: null }] };
    vi.mocked(fetchRoom).mockResolvedValueOnce(belowLimit).mockResolvedValueOnce(incomplete);
    vi.mocked(startRoom)
      .mockRejectedValueOnce(new IncompleteSelectionsError())
      .mockResolvedValueOnce({ ...belowLimit, status: 'STARTED' });
    const onRoomChange = vi.fn();
    render(<RoomSession initialRoom={belowLimit} onLeft={vi.fn()} onRoomChange={onRoomChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Start Battle' }));
    const dialog = await screen.findByRole('dialog');
    expect(startRoom).toHaveBeenCalledExactlyOnceWith(belowLimit);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Yes, start the game' }));
    expect(startRoom).toHaveBeenLastCalledWith(incomplete, true);
    expect(onRoomChange).toHaveBeenLastCalledWith({ ...belowLimit, status: 'STARTED' });
  });

  it('keeps confirmation with two remaining pilots and withdraws it when only the host remains', async () => {
    const incomplete = {
      ...readyRoom,
      maxPlayers: 3,
      players: readyRoom.players.map((player) => ({ ...player, avatarId: null })),
    };
    const threePilots = {
      ...incomplete,
      players: [...incomplete.players, { playerId: 'guest-2', playerName: 'Another pilot', avatarId: null }],
    };
    vi.mocked(fetchRoom)
      .mockResolvedValueOnce(threePilots)
      .mockResolvedValueOnce(incomplete)
      .mockResolvedValueOnce({ ...host, maxPlayers: 3 })
      .mockResolvedValueOnce(incomplete);
    render(<RoomSession initialRoom={threePilots} onLeft={vi.fn()} />);
    const launch = screen.getByRole('button', { name: 'Start Battle' });
    await userEvent.click(launch);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await act(async () => roomSocket.announceRoomUpdate());
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await act(async () => roomSocket.announceRoomUpdate());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(launch).toBeDisabled();
    await act(async () => roomSocket.announceRoomUpdate());
    expect(launch).toBeEnabled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(startRoom).not.toHaveBeenCalled();
  });

  it('explains how to retry if a stale lobby is already ready again when refreshed', async () => {
    vi.mocked(fetchRoom).mockResolvedValue(readyRoom);
    vi.mocked(startRoom).mockRejectedValueOnce(new IncompleteSelectionsError());
    render(<RoomSession initialRoom={readyRoom} onLeft={vi.fn()} />);
    const launch = screen.getByRole('button', { name: 'Start Battle' });
    await userEvent.click(launch);
    expect(
      await screen.findByText('The selections changed. Everyone is ready now. Select Start Battle again.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(launch);
    expect(startRoom).toHaveBeenCalledTimes(2);
    expect(startRoom).toHaveBeenLastCalledWith(readyRoom);
  });

  it('permits a full lobby on a map with fewer start tiles than the configured seat limit', async () => {
    const smallerMap = {
      ...readyRoom,
      maxPlayers: 4,
      startBoardConfig: [
        { x: 0, y: 1 },
        { x: 0, y: 2 },
      ],
    };
    vi.mocked(fetchRoom).mockResolvedValue(smallerMap);
    render(<RoomSession initialRoom={smallerMap} onLeft={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Start Battle' }));
    expect(startRoom).toHaveBeenCalledExactlyOnceWith(smallerMap);
  });

  it('displays readiness badges for all players in the lobby', async () => {
    render(<RoomSession initialRoom={readyRoom} onLeft={vi.fn()} />);

    expect(screen.getAllByText('Robot ✓')).toHaveLength(2);
    expect(screen.getAllByText('Tile ✓')).toHaveLength(2);
    expect(screen.getAllByText('Ready')).toHaveLength(2);
  });

  it('only exits after leaving succeeds and allows retry after failure', async () => {
    const onLeft = vi.fn();

    vi.mocked(leaveRoom).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(undefined);

    render(<RoomSession initialRoom={host} onLeft={onLeft} />);

    await userEvent.click(screen.getByRole('button', { name: 'Leave Room' }));

    expect(await screen.findByText('Could not leave. Please try again.')).toBeInTheDocument();
    expect(onLeft).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Leave Room' }));

    await waitFor(() => expect(onLeft).toHaveBeenCalledOnce());
  });

  it('shows closure after the host leaves or the backend loses the room', async () => {
    vi.mocked(fetchRoom).mockRejectedValue(new RoomRequestError('gone', 404));

    render(<RoomSession initialRoom={host} onLeft={vi.fn()} />);

    expect(await screen.findByText('This room has closed, or you are no longer a participant.')).toBeInTheDocument();

    expect(screen.queryByRole('button', { name: 'Start Battle' })).not.toBeInTheDocument();
  });
});

it('keeps the mutation result when an older room poll completes later', async () => {
  let finishPoll!: (room: JoinedRoom) => void;
  vi.mocked(fetchRoom).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finishPoll = resolve;
      }),
  );
  vi.mocked(setRoomVisibility).mockResolvedValue({ ...host, publicRoom: true });
  render(<RoomSession initialRoom={host} onLeft={vi.fn()} />);
  await userEvent.click(screen.getByRole('button', { name: 'Public' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Public' })).toHaveAttribute('aria-pressed', 'true'));
  await act(async () => finishPoll({ ...host, publicRoom: false }));
  expect(screen.getByRole('button', { name: 'Public' })).toHaveAttribute('aria-pressed', 'true');
});

it('locks other room actions while a visibility change is pending', async () => {
  let finish!: (room: JoinedRoom) => void;
  vi.mocked(setRoomVisibility).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  vi.mocked(fetchRoom).mockResolvedValue(readyRoom);
  render(<RoomSession initialRoom={readyRoom} onLeft={vi.fn()} />);
  await userEvent.click(screen.getByRole('button', { name: 'Public' }));
  expect(screen.getByRole('button', { name: 'Start Battle' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Leave Room' })).toBeDisabled();
  await act(async () => finish({ ...readyRoom, publicRoom: true }));
  expect(screen.getByRole('button', { name: 'Start Battle' })).toBeEnabled();
});

it('copies the room code and reports clipboard failure', async () => {
  const user = userEvent.setup();
  const copy = vi
    .spyOn(navigator.clipboard, 'writeText')
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error('blocked'));
  render(<RoomSession initialRoom={host} onLeft={vi.fn()} />);
  await user.click(screen.getByRole('button', { name: 'Copy Code' }));
  expect(copy).toHaveBeenCalledWith('ABC234');
  expect(screen.getByText('Room code copied.')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Copy Code' }));
  expect(screen.getByText('Could not copy. Select and copy the code manually.')).toBeInTheDocument();
});

it('updates the player section after choosing a robot', async () => {
  vi.mocked(selectRobot).mockResolvedValue({ ...host, players: [{ ...host.players[0], avatarId: 2 }] });
  render(<RoomSession initialRoom={host} onLeft={vi.fn()} />);
  await userEvent.click(screen.getByRole('button', { name: /Robot 2/i }));
  await waitFor(() => expect(selectRobot).toHaveBeenCalledWith(host, 2));
  expect(screen.getByRole('button', { name: /Robot 2/i })).toHaveAttribute('aria-pressed', 'true');
});

it.each(['host', 'guest'])(
  'navigates the %s lobby to the game when the room starts',
  async (role) => {
    const initial =
      role === 'host'
        ? host
        : { ...host, playerId: 'guest', players: [...host.players, { playerId: 'guest', playerName: 'Guest', avatarId: null }] };
    vi.mocked(fetchRoom).mockResolvedValue({ ...initial, status: 'STARTED' });
    function Lobby() {
      const [room, setRoom] = useState(initial);
      return role === 'host' ? (
        <HostBattlePage username="Host" room={room} error="" onCreate={vi.fn()} onBack={vi.fn()} onRoomChange={setRoom} />
      ) : (
        <JoinBattlePage username="Guest" room={room} onJoined={setRoom} onBack={vi.fn()} onRoomChange={setRoom} />
      );
    }
    render(
      <MemoryRouter initialEntries={['/lobby']}>
        <Routes>
          <Route path="/lobby" element={<Lobby />} />
          <Route path="/game" element={<div>Active game route</div>} />
        </Routes>
      </MemoryRouter>,
    );
    // Everyone sees the 3, 2, 1 countdown before the game opens, on top of the window wherever they have scrolled.
    const countdown = (await screen.findByText('Battle starting')).parentElement;
    expect(countdown).toHaveTextContent('Battle starting3');
    expect(countdown?.parentElement).toBe(document.body);
    // Three numbers and the question, a second each.
    expect(await screen.findByText('Active game route', {}, { timeout: 6000 })).toBeInTheDocument();
  },
  10_000,
);

it.each(['host', 'guest'])('takes the %s straight into a room that had already started', (role) => {
  const started = { ...host, status: 'STARTED' as const };
  render(
    <MemoryRouter initialEntries={['/lobby']}>
      <Routes>
        <Route
          path="/lobby"
          element={
            role === 'host' ? (
              <HostBattlePage username="Host" room={started} error="" onCreate={vi.fn()} onBack={vi.fn()} />
            ) : (
              <JoinBattlePage username="Guest" room={started} onJoined={vi.fn()} onBack={vi.fn()} />
            )
          }
        />
        <Route path="/game" element={<div>Active game route</div>} />
      </Routes>
    </MemoryRouter>,
  );
  expect(screen.getByText('Active game route')).toBeInTheDocument();
});

it('updates readiness when a player loses their selection and keeps the host start action available', async () => {
  vi.useFakeTimers();
  vi.mocked(fetchRoom)
    .mockResolvedValueOnce(readyRoom)
    .mockResolvedValueOnce({ ...readyRoom, players: readyRoom.players.map((player) => ({ ...player, startPosition: null })) });
  render(<RoomSession initialRoom={host} onLeft={vi.fn()} />);
  expect(screen.getByRole('button', { name: 'Start Battle' })).toBeDisabled();
  await act(async () => {});
  expect(screen.getByRole('button', { name: 'Start Battle' })).toBeEnabled();
  expect(screen.getAllByText('Ready')).toHaveLength(2);
  await act(async () => roomSocket.announceRoomUpdate());
  expect(screen.getByRole('button', { name: 'Start Battle' })).toBeEnabled();
  expect(screen.getByText('Starting now will randomly assign missing robots and start tiles.')).toBeInTheDocument();
  expect(screen.getAllByText('No tile')).toHaveLength(2);
  expect(startRoom).not.toHaveBeenCalled();
});

it.each([
  [{ avatarId: null, startPosition: null }, 'Please choose a robot and a start tile.'],
  [{ avatarId: 2, startPosition: null }, 'Please choose a start tile.'],
  [{ avatarId: null, startPosition: { x: 0, y: 3 } }, 'Please choose a robot.'],
  [{ avatarId: 2, startPosition: { x: 0, y: 3 } }, 'Waiting for the host to start the battle.'],
])('tells a guest what they still have to choose before waiting for the host', (setup, message) => {
  const guestRoom: JoinedRoom = {
    ...host,
    playerId: 'guest-1',
    players: [...host.players, { playerId: 'guest-1', playerName: 'Guest', ...setup }],
  };
  vi.mocked(fetchRoom).mockResolvedValue(guestRoom);
  render(<RoomSession initialRoom={guestRoom} onLeft={vi.fn()} />);
  expect(screen.getByText(message)).toBeInTheDocument();
});
