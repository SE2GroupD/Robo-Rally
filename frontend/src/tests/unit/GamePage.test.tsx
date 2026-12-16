import type { ReactNode } from 'react';
import userEvent from '@testing-library/user-event';
import type * as GameApi from '../../features/game/api/gameApi';
import type * as RoomApi from '../../features/game/api/roomApi';
import { act, render, screen, waitFor, cleanup, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GamePage } from '../../features/game/pages/GamePage';
import {
  fetchBoardState,
  prolongGamePause,
  requestGamePause,
  resumeGameEarly,
  submitPauseResumeReady,
  submitPauseVote,
  startChoiceTimer,
} from '../../features/game/api/gameApi';
import { fetchRoom, leaveRoom, RoomRequestError, type JoinedRoom } from '../../features/game/api/roomApi';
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
  announcer.announceGameUpdate = (state: unknown) => emitTo('/state-update', state);
  return { useGlobalSocket: () => client };
});
vi.mock('../../features/game/api/roomApi', async (original) => ({
  ...(await original<typeof RoomApi>()),
  fetchRoom: vi.fn(),
  startRoom: vi.fn(),
  leaveRoom: vi.fn(),
}));

vi.mock('../../features/game/components/map/Map', () => ({
  Map: ({ robots, onShown }: { robots: { playerId: string; avatarId: number }[]; onShown: () => void }) => (
    <>
      <div>Game board</div>
      <button type="button" onClick={onShown}>
        Board drawn
      </button>
      <output aria-label="Robot avatars">{robots.map((robot) => `${robot.playerId}:${robot.avatarId}`).join(' ')}</output>
    </>
  ),
}));

vi.mock('../../features/game/components/programming/ProgrammingPhase', () => ({
  ProgrammingPhase: ({
    roomId,
    round,
    board,
    pendingAction,
    footer,
  }: {
    roomId: string;
    round: number | null;
    board?: ReactNode;
    pendingAction?: ReactNode;
    footer?: ReactNode;
  }) => (
    <div>
      {board}
      {pendingAction}
      {`${roomId}/round-${round}`}
      {footer}
    </div>
  ),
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
  players: [{ playerId: 'host-1', playerName: 'Host', avatarId: null }],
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

describe('active game', () => {
  it('shows guests the same game as the host, without a start button', async () => {
    const guest = {
      ...host,
      playerId: 'guest',
      players: [...host.players, { playerId: 'guest', playerName: 'Friend', avatarId: null }],
    };

    vi.mocked(fetchRoom).mockResolvedValue({ ...guest, status: 'STARTED' });

    render(<GamePage room={guest} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);

    expect(await screen.findByText('Game board')).toBeInTheDocument();
    expect(screen.getByText('game-1/round-1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start Battle' })).not.toBeInTheDocument();
  });

  it('starts the fifth-register choice timer only after earlier moves have animated', async () => {
    vi.useFakeTimers();
    vi.mocked(startChoiceTimer).mockResolvedValue(undefined);
    const room = { ...host, status: 'STARTED' as const };
    vi.mocked(fetchRoom).mockResolvedValue(room);
    render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);
    await act(async () => {});
    const previous = { playerId: 'host-1', x: 0, y: 0, direction: 'NORTH' as const };
    const waiting = {
      ...boardState,
      revision: 2,
      readyPlayers: {},
      robots: [previous],
      lastResolution: {
        round: 1,
        startingRobots: [previous],
        steps: Array.from({ length: 4 }, (_, index) => ({
          registerNumber: index + 1,
          phases: [{ phase: 'CARD' as const, robots: [{ ...previous, card: 'MOVE_1' as const }] }],
        })),
      },
      pendingChoices: [
        {
          playerId: 'host-1',
          registerNumber: 5,
          card: 'WEASEL_ROUTINE' as const,
          options: ['TURN_LEFT' as const],
          kind: 'CARD' as const,
          presentationId: 'choice-5',
          deadline: null,
        },
      ],
    };
    vi.mocked(fetchBoardState).mockResolvedValue(waiting);
    vi.mocked(startChoiceTimer).mockImplementation(async () => {
      vi.mocked(fetchBoardState).mockResolvedValue({
        ...waiting,
        pendingChoices: [{ ...waiting.pendingChoices[0], deadline: '2026-01-01T00:00:15Z' }],
      });
    });
    await act(async () => roomSocket.announceGameUpdate(waiting));
    expect(startChoiceTimer).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: 'Choose your turn' })).not.toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(startChoiceTimer).toHaveBeenCalledWith('game-1', 'choice-5');
  });

  it('retries the presented choice timer after a temporary network failure', async () => {
    vi.useFakeTimers();
    vi.mocked(startChoiceTimer).mockResolvedValue(undefined);
    const room = { ...host, status: 'STARTED' as const };
    vi.mocked(fetchRoom).mockResolvedValue(room);
    render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);
    await act(async () => {});
    const previous = { playerId: 'host-1', x: 0, y: 0, direction: 'NORTH' as const };
    const waiting = {
      ...boardState,
      revision: 2,
      readyPlayers: {},
      robots: [previous],
      lastResolution: {
        round: 1,
        startingRobots: [previous],
        steps: Array.from({ length: 4 }, (_, index) => ({
          registerNumber: index + 1,
          phases: [{ phase: 'CARD' as const, robots: [{ ...previous, card: 'MOVE_1' as const }] }],
        })),
      },
      pendingChoices: [
        {
          playerId: 'host-1',
          registerNumber: 5,
          card: 'WEASEL_ROUTINE' as const,
          options: ['TURN_LEFT' as const],
          kind: 'CARD' as const,
          presentationId: 'choice-5',
          deadline: null,
        },
      ],
    };
    vi.mocked(fetchBoardState).mockResolvedValue(waiting);
    vi.mocked(startChoiceTimer)
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementation(async () => {
        vi.mocked(fetchBoardState).mockResolvedValue({
          ...waiting,
          pendingChoices: [{ ...waiting.pendingChoices[0], deadline: '2026-01-01T00:00:15Z' }],
        });
      });
    await act(async () => roomSocket.announceGameUpdate(waiting));
    expect(startChoiceTimer).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: 'Choose your turn' })).not.toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(startChoiceTimer).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(startChoiceTimer).toHaveBeenCalledTimes(2);
    expect(startChoiceTimer).toHaveBeenLastCalledWith('game-1', 'choice-5');
  });

  it('asks only the player the round is waiting on to choose their Weasel Routine turn', async () => {
    const guest = { playerId: 'guest', playerName: 'Friend', avatarId: null };
    const room = { ...host, status: 'STARTED' as const, players: [...host.players, guest] };
    const weasel = { registerNumber: 2, card: 'WEASEL_ROUTINE' as const, options: ['TURN_LEFT' as const] };
    vi.mocked(fetchRoom).mockResolvedValue(room);
    const lastResolution: BoardStateDto['lastResolution'] = {
      round: boardState.round,
      startingRobots: [],
      steps: [],
      revealedRegisters: [
        { 'host-1': 'MOVE_1', guest: 'MOVE_2' },
        { 'host-1': 'SPAM', guest: 'MOVE_3' },
      ],
    };
    vi.mocked(fetchBoardState).mockResolvedValue({
      ...boardState,
      lastResolution,
      pendingChoices: [{ playerId: 'host-1', ...weasel }],
    });

    render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);
    expect(await screen.findByRole('dialog', { name: 'Choose your turn' })).toBeInTheDocument();
    expect(screen.queryByRole('complementary', { name: 'Waiting for a special card choice' })).not.toBeInTheDocument();
    const panel = within(await screen.findByRole('region', { name: 'Revealed registers' }));
    expect(panel.getByText('Friend')).toBeVisible();
    expect(panel.getAllByText('R2')).toHaveLength(2);
    for (const card of panel.getAllByRole('button')) expect(card).toBeDisabled();
    expect(panel.getByRole('button', { name: 'SPAM' })).toBeVisible();
    expect(panel.getByRole('button', { name: 'Replaced by Weasel Routine' })).toBeVisible();
    expect(panel.getByRole('button', { name: 'Move 3' })).toBeVisible();
    expect(panel.getByRole('button', { name: 'Move 1' })).toBeVisible();
    expect(panel.queryByText('R3')).toBeNull();
    cleanup();

    vi.mocked(fetchBoardState).mockResolvedValue({
      ...boardState,
      lastResolution: {
        ...lastResolution,
        revealedRegisters: [
          { 'host-1': 'MOVE_1', guest: 'MOVE_2' },
          { 'host-1': 'MOVE_3', guest: 'WEASEL_ROUTINE' },
        ],
      },
      pendingChoices: [{ playerId: 'guest', ...weasel }],
    });
    render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);
    expect(await screen.findByText('to choose a Weasel Routine turn')).toBeInTheDocument();
    const waitingNotice = await screen.findByRole('complementary', { name: 'Waiting for a special card choice' });
    expect(within(waitingNotice).getByText('Friend')).toBeInTheDocument();
    expect(within(waitingNotice).getByText('Weasel Routine')).toBeInTheDocument();
    expect(
      within(await screen.findByRole('region', { name: 'Revealed registers' })).getByRole('button', { name: 'Weasel Routine' }),
    ).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks a rebooted player for a facing and tells the others what the round waits for', async () => {
    const guest = { playerId: 'guest', playerName: 'Friend', avatarId: null };
    const room = { ...host, status: 'STARTED' as const, players: [...host.players, guest] };
    const reboot = {
      registerNumber: 1,
      card: null,
      options: [],
      kind: 'REBOOT_DIRECTION' as const,
      directions: ['NORTH' as const, 'EAST' as const, 'SOUTH' as const, 'WEST' as const],
    };
    vi.mocked(fetchRoom).mockResolvedValue(room);
    vi.mocked(fetchBoardState).mockResolvedValue({ ...boardState, pendingChoices: [{ playerId: 'host-1', ...reboot }] });

    render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);
    expect(await screen.findByRole('dialog', { name: 'Choose your facing' })).toBeInTheDocument();
    cleanup();

    vi.mocked(fetchBoardState).mockResolvedValue({ ...boardState, pendingChoices: [{ playerId: 'guest', ...reboot }] });
    render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);
    expect(await screen.findByText('to pick a facing after a reboot')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the current player when it is their turn', async () => {
    vi.mocked(fetchRoom).mockResolvedValue({ ...host, status: 'STARTED' });

    render(<GamePage room={{ ...host, status: 'STARTED' }} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);

    expect(await screen.findByText('Your turn')).toBeInTheDocument();
    expect(screen.getByText('Choose 5 cards')).toBeInTheDocument();
  });

  it('shows pilots from live robot assignments even when room avatars are unavailable', async () => {
    vi.mocked(fetchRoom).mockResolvedValue({ ...host, status: 'STARTED' });
    vi.mocked(fetchBoardState).mockResolvedValue({
      ...boardState,
      robots: [{ playerId: 'host-1', x: 1, y: 1, direction: 'NORTH' }],
    });

    render(<GamePage room={{ ...host, status: 'STARTED' }} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);

    expect(await screen.findByRole('button', { name: /Host \(You\), place 1/ })).toContainHTML('<img');
  });

  it('shows checkpoint progress for every player', async () => {
    const room = {
      ...host,
      status: 'STARTED' as const,
      players: [...host.players, { playerId: 'guest-1', playerName: 'Friend', avatarId: null }],
    };
    vi.mocked(fetchRoom).mockResolvedValue(room);
    vi.mocked(fetchBoardState).mockResolvedValue({
      ...boardState,
      checkpointProgress: [
        { playerId: 'host-1', nextCheckpoint: 2, completedCheckpoints: [1] },
        { playerId: 'guest-1', nextCheckpoint: 1, completedCheckpoints: [] },
      ],
    });

    render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);

    const positions = await screen.findByRole('region', { name: 'Race positions' });
    await waitFor(() =>
      expect(
        within(positions)
          .getAllByRole('button')
          .map((button) => button.getAttribute('aria-label')),
      ).toEqual([
        'Host (You), place 1, 1 of 4 checkpoints completed, next checkpoint 2, 0 of 5 registers filled, not submitted',
        'Friend, place 2, 0 of 4 checkpoints completed, next checkpoint 1, 0 of 5 registers filled, not submitted',
        // The host can kick everyone else.
        'Kick Friend',
      ]),
    );
  });

  it('shows how many registers every player has filled and who has submitted', async () => {
    const room = {
      ...host,
      status: 'STARTED' as const,
      players: [...host.players, { playerId: 'guest-1', playerName: 'Friend', avatarId: null }],
    };
    vi.mocked(fetchRoom).mockResolvedValue(room);
    vi.mocked(fetchBoardState).mockResolvedValue({
      ...boardState,
      lockedInPlayerIds: ['guest-1'],
      registerCounts: { 'host-1': 3, 'guest-1': 5 },
    });

    render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);

    const positions = await screen.findByRole('region', { name: 'Race positions' });
    await waitFor(() => {
      const labels = within(positions)
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label'));
      expect(labels[0]).toContain('3 of 5 registers filled, not submitted');
      expect(labels[1]).toContain('5 of 5 registers filled, submitted');
    });
    expect(within(positions).getByText('3 / 5')).toBeInTheDocument();
    expect(within(positions).getByText('5 / 5')).toBeInTheDocument();
    expect(within(positions).getByText('Submitted')).toBeInTheDocument();
    expect(within(positions).getByText('Programming')).toBeInTheDocument();
  });

  it('shows the result while keeping the board and final program visible', async () => {
    const room = {
      ...host,
      status: 'STARTED' as const,
      players: [{ ...host.players[0], avatarId: 3 }],
    };
    vi.mocked(fetchRoom).mockResolvedValue(room);
    vi.mocked(fetchBoardState).mockResolvedValue({
      ...boardState,
      winner: { playerId: 'host-1' },
      checkpointProgress: [{ playerId: 'host-1', nextCheckpoint: 5, completedCheckpoints: [1, 2, 3, 4] }],
    });

    render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);

    expect(await screen.findByRole('dialog', { name: 'You won!' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'You won!' })).toBeInTheDocument();
    expect(screen.getAllByText('Host').length).toBeGreaterThan(0);
    expect(screen.getByText('Game board')).toBeInTheDocument();
    expect(screen.getByText('game-1/round-null')).toBeInTheDocument();
    expect(screen.queryByText('game-1/round-1')).not.toBeInTheDocument();
    expect(screen.queryByText('Your turn')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Host \(You\), place 1, 4 of 4/ })).toBeInTheDocument();
    expect(screen.queryByText('Next 5')).not.toBeInTheDocument();
  });
});

it('preserves replay status and resumes programming after resolution', async () => {
  vi.useFakeTimers();
  const room = { ...host, status: 'STARTED' as const };
  vi.mocked(fetchRoom).mockResolvedValue(room);
  vi.mocked(fetchBoardState)
    .mockResolvedValueOnce(boardState)
    .mockResolvedValue({
      ...boardState,
      round: 2,
      lastResolution: { round: 1, startingRobots: [], steps: [] },
    });
  const { unmount } = render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);
  await act(async () => {});
  await act(async () => {
    window.dispatchEvent(new Event('focus'));
    await Promise.resolve();
  });
  expect(screen.getByRole('button', { name: /Host \(You\), place 1, 0 of 4/ })).toBeInTheDocument();
  expect(screen.getByText('Resolving moves…')).toBeInTheDocument();
  expect(screen.getByText('game-1/round-null')).toBeInTheDocument();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(350);
  });
  expect(screen.getByText('game-1/round-2')).toBeInTheDocument();
  expect(screen.queryByText('Resolving moves…')).not.toBeInTheDocument();
  const roomSignal = vi.mocked(fetchRoom).mock.calls[0][1];
  const boardSignal = vi.mocked(fetchBoardState).mock.calls[0][1];
  unmount();
  expect(roomSignal.aborted).toBe(true);
  expect(boardSignal?.aborted).toBe(true);
});

it('shows ready pilots from the server state', async () => {
  const room = { ...host, status: 'STARTED' as const };
  vi.mocked(fetchRoom).mockResolvedValue(room);
  vi.mocked(fetchBoardState).mockResolvedValue({
    ...boardState,
    robots: [{ playerId: 'host-1', x: 1, y: 1, direction: 'NORTH' }],
    lockedInPlayerIds: ['host-1'],
  });
  render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);
  expect(await screen.findByTitle('Ready')).toBeInTheDocument();
  expect(screen.getByText('All players are ready')).toBeInTheDocument();
});

it('keeps the game open after a failed leave and allows retry', async () => {
  const room = { ...host, status: 'STARTED' as const };
  const onBack = vi.fn();
  vi.mocked(fetchRoom).mockResolvedValue(room);
  vi.mocked(leaveRoom).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(undefined);
  render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={onBack} />);
  await userEvent.click(screen.getByRole('button', { name: 'Leave Room' }));
  expect(await screen.findByText('Could not leave. Please try again.')).toBeInTheDocument();
  expect(onBack).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Leave Room' }));
  await waitFor(() => expect(onBack).toHaveBeenCalledOnce());
});

it('shows only recorded registers after a stop and resets them when reopening the replay', async () => {
  const room = { ...host, status: 'STARTED' as const };
  const robot = { playerId: 'host-1', x: 1, y: 1, direction: 'NORTH' as const };
  vi.mocked(fetchRoom).mockResolvedValue(room);
  vi.mocked(fetchBoardState).mockResolvedValue({
    ...boardState,
    stopped: true,
    robots: [robot],
    lastResolution: { round: 2, startingRobots: [robot], steps: [], revealedRegisters: [{ 'host-1': 'MOVE_3' }] },
    matchReplay: [
      {
        round: 1,
        startingRobots: [robot],
        revealedRegisters: [{ 'host-1': 'SPAM' }],
        steps: [
          {
            registerNumber: 1,
            phases: [{ phase: 'CARD', robots: [{ ...robot, card: 'SPAM', replacement: 'MOVE_1' }] }],
          },
        ],
      },
    ],
  });
  render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);
  const region = () => screen.queryByRole('region', { name: 'Revealed registers' });
  const watch = await screen.findByRole('button', { name: 'Watch replay' });
  expect(region()).toBeNull();
  act(() => watch.click());
  expect(region()).toBeNull();
  act(() => screen.getByRole('button', { name: 'Next replay step' }).click());
  const standings = within(screen.getByLabelText('Race standings'));
  const panel = within(standings.getByRole('region', { name: 'Revealed registers' }));
  expect(panel.getByRole('button', { name: 'SPAM' })).toBeDisabled();
  expect(panel.getByRole('button', { name: 'Replaced by Move 1' })).toBeDisabled();
  expect(panel.queryByRole('button', { name: 'Move 3' })).toBeNull();
  act(() => screen.getByRole('button', { name: 'Exit replay' }).click());
  expect(region()).toBeNull();
  act(() => screen.getByRole('button', { name: 'Watch replay' }).click());
  expect(region()).toBeNull();
});

it('keeps completed rounds available as a read-only replay after the player leaves', async () => {
  const user = userEvent.setup();
  const room = {
    ...host,
    status: 'STARTED' as const,
    players: [
      { ...host.players[0], avatarId: 3 },
      { playerId: 'guest', playerName: 'Guest', avatarId: 2 },
    ],
  };
  const robot = { playerId: 'host-1', x: 1, y: 1, direction: 'NORTH' as const };
  vi.mocked(fetchRoom).mockResolvedValue(room);
  vi.mocked(fetchBoardState).mockResolvedValue({
    ...boardState,
    round: 2,
    robots: [robot],
    matchReplay: [
      {
        round: 1,
        startingRobots: [robot],
        steps: [
          {
            registerNumber: 1,
            phases: [{ phase: 'CARD', robots: [{ ...robot, x: 2, card: 'MOVE_1' }] }],
          },
        ],
      },
    ],
  });
  vi.mocked(leaveRoom).mockResolvedValue(undefined);
  const onBack = vi.fn();

  render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={onBack} />);
  await user.click(await screen.findByRole('button', { name: 'Leave Room' }));

  await waitFor(() => expect(leaveRoom).toHaveBeenCalledOnce());
  expect(onBack).not.toHaveBeenCalled();
  expect(await screen.findByRole('dialog', { name: 'Replay available' })).toBeInTheDocument();
  expect(screen.queryByRole('contentinfo', { name: 'Match replay controls' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Watch replay' }));
  expect(await screen.findByRole('contentinfo', { name: 'Match replay controls' })).toBeInTheDocument();
  expect(screen.getAllByText('Round 1')).toHaveLength(2);
  expect(screen.getByRole('button', { name: 'Back to Menu' })).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Exit replay' }));
  expect(onBack).toHaveBeenCalledOnce();
});

it('shows room closure during a running game', async () => {
  vi.mocked(fetchRoom).mockRejectedValue(new RoomRequestError('gone', 404));
  render(<GamePage room={{ ...host, status: 'STARTED' }} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);
  expect(await screen.findByText('Room unavailable')).toBeInTheDocument();
  expect(screen.queryByText('Game board')).not.toBeInTheDocument();
});

it('offers the completed-round replay when another player closes the room', async () => {
  const room = {
    ...host,
    status: 'STARTED' as const,
    players: [
      { ...host.players[0], avatarId: 3 },
      { playerId: 'guest', playerName: 'Guest', avatarId: 2 },
    ],
  };
  const robot = { playerId: 'host-1', x: 1, y: 1, direction: 'NORTH' as const };
  vi.mocked(fetchRoom).mockResolvedValueOnce(room).mockRejectedValue(new RoomRequestError('The host left.', 404));
  vi.mocked(fetchBoardState).mockResolvedValue({
    ...boardState,
    round: 2,
    robots: [robot],
    matchReplay: [{ round: 1, startingRobots: [robot], steps: [] }],
  });
  const onBack = vi.fn();

  render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={onBack} />);

  expect(await screen.findByText('Game board')).toBeInTheDocument();
  await act(async () => roomSocket.announceRoomUpdate());
  const replayChoice = await screen.findByRole('dialog', { name: 'Replay available' });
  expect(screen.queryByRole('contentinfo', { name: 'Match replay controls' })).not.toBeInTheDocument();
  expect(screen.queryByText('Room unavailable')).not.toBeInTheDocument();
  await userEvent.click(within(replayChoice).getByRole('button', { name: 'Back to Menu' }));
  expect(onBack).toHaveBeenCalledOnce();
});

it('waits for every register to replay before showing the winner', async () => {
  vi.useFakeTimers();

  const room = {
    ...host,
    status: 'STARTED' as const,
    players: [{ ...host.players[0], avatarId: 3 }],
  };
  const robot = { playerId: 'host-1', x: 1, y: 1, direction: 'NORTH' as const };
  const winningState: BoardStateDto = {
    ...boardState,
    checkpointProgress: [{ playerId: 'host-1', nextCheckpoint: 5, completedCheckpoints: [1, 2, 3, 4] }],
    winner: { playerId: 'host-1' },
    robots: [robot],
    round: 2,
    lastResolution: {
      round: 1,
      startingRobots: [robot],
      steps: Array.from({ length: 5 }, (_, index) => ({
        registerNumber: index + 1,
        phases: [{ phase: 'CARD' as const, robots: [{ ...robot, card: 'TURN_LEFT' as const }] }],
      })),
    },
  };

  vi.mocked(fetchRoom).mockResolvedValue(room);
  vi.mocked(fetchBoardState)
    .mockResolvedValueOnce({ ...boardState, robots: [robot] })
    .mockResolvedValue(winningState);

  render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);
  await act(async () => {});

  await act(async () => {
    window.dispatchEvent(new Event('focus'));
    await Promise.resolve();
  });

  expect(screen.getByRole('button', { name: /Host \(You\), place 1, 0 of 4/ })).toBeInTheDocument();
  expect(screen.getByText('Resolving moves…')).toBeInTheDocument();
  expect(screen.queryByRole('dialog', { name: 'You won!' })).not.toBeInTheDocument();
  expect(screen.queryByText('game-1/round-2')).not.toBeInTheDocument();

  await act(async () => {
    await vi.advanceTimersByTimeAsync(1750);
  });

  expect(screen.getByRole('button', { name: /Host \(You\), place 1, 0 of 4/ })).toBeInTheDocument();
  expect(screen.getByText('Resolving moves…')).toBeInTheDocument();
  expect(screen.queryByRole('dialog', { name: 'You won!' })).not.toBeInTheDocument();

  await act(async () => {
    await vi.advanceTimersByTimeAsync(350);
  });

  await act(async () => {
    await vi.advanceTimersByTimeAsync(20);
  });
  expect(screen.getByRole('button', { name: /Host \(You\), place 1, 4 of 4/ })).toBeInTheDocument();
  expect(screen.getByRole('dialog', { name: 'You won!' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'You won!' })).toBeInTheDocument();
  expect(screen.getAllByText('Host').length).toBeGreaterThan(0);
  expect(screen.getByText('Game board')).toBeInTheDocument();
  expect(screen.getByText('game-1/round-null')).toBeInTheDocument();
  expect(screen.queryByText('Resolving moves…')).not.toBeInTheDocument();
});

it('dismisses and reopens frozen results and only leaves after a successful request', async () => {
  const user = userEvent.setup();
  const room = {
    ...host,
    status: 'STARTED' as const,
    players: [
      { ...host.players[0], avatarId: 3 },
      { playerId: 'guest', playerName: 'Guest', avatarId: 2 },
    ],
  };
  vi.mocked(fetchRoom).mockResolvedValue(room);
  vi.mocked(fetchBoardState).mockResolvedValue({ ...boardState, winner: { playerId: 'host-1' } });
  vi.mocked(leaveRoom).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(undefined);
  const onBack = vi.fn();
  render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={onBack} />);
  const dialog = await screen.findByRole('dialog', { name: 'You won!' });
  expect(screen.getByRole('heading', { name: 'You won!' })).toHaveFocus();
  await user.click(screen.getByRole('button', { name: 'View board' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Show results' })).toHaveFocus();
  vi.mocked(fetchRoom).mockResolvedValue({ ...room, players: [{ ...room.players[0], playerName: 'Renamed' }] });
  await act(async () => roomSocket.announceRoomUpdate());
  await waitFor(() => expect(fetchRoom).toHaveBeenCalledTimes(2));
  await user.click(screen.getByRole('button', { name: 'Show results' }));
  expect(dialog).toHaveTextContent('Guest');
  expect(dialog).not.toHaveTextContent('Renamed');
  await act(async () => {
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
  });
  expect(screen.getByRole('button', { name: 'Show results' })).toHaveFocus();
  await user.click(screen.getByRole('button', { name: 'Show results' }));
  await user.click(screen.getByRole('button', { name: 'Back to menu' }));
  expect(dialog).toHaveTextContent('Could not leave. Please try again.');
  expect(onBack).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Back to menu' }));
  await waitFor(() => expect(onBack).toHaveBeenCalledOnce());
});

it.each([true, false])('keeps the guest podium after the host leaves (replay available: %s)', async (hasReplay) => {
  const user = userEvent.setup();
  const room = {
    ...host,
    status: 'STARTED' as const,
    playerId: 'guest',
    players: [host.players[0], { playerId: 'guest', playerName: 'Guest', avatarId: 2 }],
  };
  const robot = { playerId: 'host-1', x: 1, y: 1, direction: 'NORTH' as const };
  vi.mocked(fetchRoom).mockResolvedValueOnce(room).mockRejectedValue(new RoomRequestError('The host left.', 404));
  vi.mocked(fetchBoardState).mockResolvedValue({
    ...boardState,
    robots: [robot],
    winner: { playerId: 'host-1' },
    matchReplay: hasReplay ? [{ round: 1, startingRobots: [robot], steps: [] }] : [],
  });
  const onBack = vi.fn();
  render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={onBack} />);

  const dialog = await screen.findByRole('dialog', { name: 'Host wins!' });
  await act(async () => roomSocket.announceRoomUpdate());
  expect(dialog).toBeVisible();
  expect(within(dialog).getByLabelText('Race podium')).toBeVisible();
  expect(screen.queryByRole('dialog', { name: 'Replay available' })).not.toBeInTheDocument();

  if (hasReplay) {
    await user.click(within(dialog).getByRole('button', { name: 'Watch replay' }));
    await user.click(screen.getByRole('button', { name: 'Exit replay' }));
    expect(onBack).not.toHaveBeenCalled();
  } else {
    await user.click(within(dialog).getByRole('button', { name: 'View board' }));
  }
  await user.click(screen.getByRole('button', { name: 'Show results' }));
  await user.click(within(dialog).getByRole('button', { name: 'Back to menu' }));
  expect(onBack).toHaveBeenCalledOnce();
  expect(leaveRoom).not.toHaveBeenCalled();
});

it('shows fallback board robots in both the podium and standings when no robot was selected', async () => {
  const room = {
    ...host,
    status: 'STARTED' as const,
    players: [...host.players, { playerId: 'guest', playerName: 'Guest', avatarId: null }],
  };
  vi.mocked(fetchRoom).mockResolvedValue(room);
  vi.mocked(fetchBoardState).mockResolvedValue({ ...boardState, winner: { playerId: 'guest' } });
  render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);
  const dialog = await screen.findByRole('dialog', { name: 'Guest wins!' });
  expect(within(dialog).getAllByRole('img', { name: 'Robot 2' })).toHaveLength(2);
  expect(within(dialog).getAllByRole('img', { name: 'Robot 1' })).toHaveLength(2);
  expect(within(dialog).queryByLabelText('Robot unavailable')).not.toBeInTheDocument();
});

describe('entering the game', () => {
  it('asks "Are you ready?" until the board is drawn, answers "GO!", then shows the game', async () => {
    const room = { ...host, status: 'STARTED' as const };
    vi.mocked(fetchRoom).mockResolvedValue(room);
    render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);

    const screenBody = (await screen.findByText('Game board')).closest('.isolate');
    expect(screen.getByText('Are you ready?')).toBeInTheDocument();
    expect(screen.queryByText('GO!')).not.toBeInTheDocument();
    expect(screenBody).toHaveClass('opacity-0');

    await userEvent.click(screen.getByRole('button', { name: 'Board drawn' }));
    // "GO!" appears only now, exactly once, while the question collapses.
    expect(screen.getAllByText('GO!')).toHaveLength(1);
    expect(screen.getByText('GO!')).toHaveClass('intro-go-in');
    expect(screen.getByText('Are you ready?')).toHaveClass('intro-ask-out');
    expect(screenBody).toHaveClass('opacity-0');

    await waitFor(() => expect(screenBody).toHaveClass('game-enter'), { timeout: 3000 });
    expect(screen.getByText('GO!')).toHaveClass('intro-go-out');
    await waitFor(() => expect(screen.queryByText('GO!')).not.toBeInTheDocument(), { timeout: 3000 });
  });

  it('shows the game anyway if the board never arrives, quickly when motion is reduced', () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    vi.mocked(fetchBoardState).mockReturnValue(new Promise(() => {}));
    render(<GamePage room={{ ...host, status: 'STARTED' }} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);

    expect(screen.getByText('Are you ready?')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(10_000));
    expect(screen.getByText('GO!')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(350));
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByText('GO!')).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe('error states', () => {
  it('offers a retry when a solo game could not start', async () => {
    const onRetry = vi.fn();
    const onBack = vi.fn();
    render(<GamePage room={null} isStarting={false} error="Could not start the game." onRetry={onRetry} onBack={onBack} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Could not start the game.');
    await userEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    await userEvent.click(screen.getByRole('button', { name: 'Back to Menu' }));
    expect(onRetry).toHaveBeenCalled();
    expect(onBack).toHaveBeenCalled();
  });

  it('tells the player when the game state cannot be refreshed', async () => {
    vi.mocked(fetchRoom).mockRejectedValue(new Error('offline'));
    vi.mocked(fetchBoardState).mockRejectedValue(new Error('offline'));
    render(<GamePage room={{ ...host, status: 'STARTED' }} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);

    const alerts = await screen.findAllByRole('alert');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toHaveTextContent('Unable to refresh the game. Reconnecting…');
  });
});

it('draws a robot whose player already left with the default artwork', async () => {
  vi.mocked(fetchRoom).mockResolvedValue({ ...host, status: 'STARTED' });
  vi.mocked(fetchBoardState).mockResolvedValue({
    ...boardState,
    robots: [{ playerId: 'departed', x: 0, y: 0, direction: 'EAST' }],
  });
  render(<GamePage room={{ ...host, status: 'STARTED' }} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);

  await waitFor(() => expect(screen.getByRole('status', { name: 'Robot avatars' })).toHaveTextContent('departed:1'));
});

it('handles scheduling a pause, voting, host prolong/early resume, and hiding host controls from guests', async () => {
  const user = userEvent.setup();
  const room = {
    ...host,
    status: 'STARTED' as const,
    players: [
      { playerId: 'host-1', playerName: 'Host', avatarId: 1 },
      { playerId: 'guest-1', playerName: 'Friend', avatarId: 2 },
      { playerId: 'guest-2', playerName: 'Absent', avatarId: 3 },
    ],
  };
  vi.mocked(fetchRoom).mockResolvedValue(room);
  vi.mocked(fetchBoardState).mockResolvedValue(boardState);

  const { unmount } = render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);
  const pauseBtn = await screen.findByRole('button', { name: 'Pause Game' });
  await user.click(pauseBtn);
  const scheduleDialog = await screen.findByRole('dialog', { name: 'Schedule Pause' });
  await user.click(within(scheduleDialog).getByRole('button', { name: '+5 min' }));
  expect(requestGamePause).toHaveBeenCalledWith('game-1', expect.any(Number));
  unmount();

  // Open vote where Friend requested pause with a scheduled resume time and Host can vote Yes or No:
  const scheduledMs = Date.now() + 5 * 60_000;
  vi.mocked(fetchBoardState).mockResolvedValue({
    ...boardState,
    pauseState: {
      round: 1,
      requestedByPlayerId: 'guest-1',
      status: 'OPEN',
      votes: { 'guest-1': true },
      voteEndsAtEpochMs: Date.now() + 15_000,
      requestedResumeAtEpochMs: scheduledMs,
      resumeReadyPlayerIds: [],
      pausedInCurrentRound: false,
    },
  });
  const openView = render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);
  expect(await screen.findByText('Friend requested a pause')).toBeInTheDocument();
  expect(screen.getByText(/Resume at /)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Pause Game' })).toBeDisabled();
  await user.click(screen.getByRole('button', { name: 'Vote Yes' }));
  expect(submitPauseVote).toHaveBeenCalledWith('game-1', true);
  openView.unmount();

  // Failed vote result is shown to all players:
  vi.mocked(fetchBoardState).mockResolvedValue({
    ...boardState,
    pauseState: {
      round: 1,
      requestedByPlayerId: 'guest-1',
      status: 'FAILED',
      votes: { 'guest-1': true, 'host-1': false },
      resumeReadyPlayerIds: [],
      pausedInCurrentRound: false,
    },
  });
  const failedView = render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);
  expect(await screen.findByText(/Pause vote failed/)).toBeInTheDocument();
  failedView.unmount();

  // Passed vote shows Host the Game Paused dialog with countdown, Ready to Resume, Prolong, and Resume Early:
  const pauseEndMs = Date.now() + 5 * 60_000;
  vi.mocked(fetchBoardState).mockResolvedValue({
    ...boardState,
    pauseState: {
      round: 1,
      requestedByPlayerId: 'guest-1',
      status: 'PASSED',
      votes: { 'guest-1': true, 'host-1': true },
      requestedResumeAtEpochMs: pauseEndMs,
      pauseEndsAtEpochMs: pauseEndMs,
      resumeReadyPlayerIds: ['guest-1'],
      pausedInCurrentRound: true,
    },
  });
  const hostPausedView = render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);
  const pausedDialog = await screen.findByRole('dialog', { name: 'Game Paused' });
  expect(within(pausedDialog).getByRole('status', { name: 'Pause countdown' })).toHaveTextContent('05:00');
  await user.click(within(pausedDialog).getByRole('button', { name: 'Ready to Resume' }));
  expect(submitPauseResumeReady).toHaveBeenCalledWith('game-1', true);

  await user.click(within(pausedDialog).getByRole('button', { name: 'Prolong +2 min' }));
  expect(prolongGamePause).toHaveBeenCalledWith('game-1', pauseEndMs + 2 * 60_000);

  await user.click(within(pausedDialog).getByRole('button', { name: 'Resume Early' }));
  expect(resumeGameEarly).toHaveBeenCalledWith('game-1');
  hostPausedView.unmount();

  // Guest does NOT see Host Controls (Prolong / Resume Early):
  const guestRoom = { ...room, playerId: 'guest-1' };
  vi.mocked(fetchRoom).mockResolvedValue(guestRoom);
  render(<GamePage room={guestRoom} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);
  const guestDialog = await screen.findByRole('dialog', { name: 'Game Paused' });
  expect(within(guestDialog).queryByRole('button', { name: 'Prolong +2 min' })).not.toBeInTheDocument();
  expect(within(guestDialog).queryByRole('button', { name: 'Resume Early' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Pause Game' })).toBeDisabled();
});

it('handles rejected pause API calls gracefully without crashing the game page', async () => {
  const user = userEvent.setup();
  const room = { ...host, status: 'STARTED' as const };
  vi.mocked(fetchRoom).mockResolvedValue(room);
  vi.mocked(fetchBoardState).mockResolvedValue(boardState);
  vi.mocked(requestGamePause).mockRejectedValueOnce(new Error('Failed to request pause'));

  render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);
  await user.click(await screen.findByRole('button', { name: 'Pause Game' }));
  const scheduleDialog = await screen.findByRole('dialog', { name: 'Schedule Pause' });
  await user.click(within(scheduleDialog).getByRole('button', { name: '+2 min' }));

  expect(requestGamePause).toHaveBeenCalledWith('game-1', expect.any(Number));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Schedule Pause' })).not.toBeInTheDocument());
});

it('steps away to menu without calling leaveRoom during an ongoing or paused game when onStepAway is provided', async () => {
  const user = userEvent.setup();
  const room = { ...host, status: 'STARTED' as const };
  const onStepAway = vi.fn();
  const pauseEndMs = Date.now() + 5 * 60_000;
  vi.mocked(fetchRoom).mockResolvedValue(room);
  vi.mocked(fetchBoardState).mockResolvedValue({
    ...boardState,
    pauseState: {
      round: 1,
      requestedByPlayerId: 'host-1',
      status: 'PASSED',
      votes: { 'host-1': true },
      requestedResumeAtEpochMs: pauseEndMs,
      pauseEndsAtEpochMs: pauseEndMs,
      resumeReadyPlayerIds: [],
      pausedInCurrentRound: true,
    },
  });

  render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} onStepAway={onStepAway} />);
  const pausedDialog = await screen.findByRole('dialog', { name: 'Game Paused' });
  await user.click(within(pausedDialog).getByRole('button', { name: 'Back to Menu (Rejoin Later)' }));
  expect(onStepAway).toHaveBeenCalledTimes(1);
  expect(leaveRoom).not.toHaveBeenCalled();

  const headerBackBtn = screen.getByRole('button', { name: 'Back to Menu' });
  expect(headerBackBtn).toBeEnabled();
  await user.click(headerBackBtn);
  expect(onStepAway).toHaveBeenCalledTimes(2);
  expect(leaveRoom).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Leave Room' })).toBeDisabled();
});

it('keeps an interactive choice available until the approved pause takes effect', async () => {
  const room = { ...host, status: 'STARTED' as const };
  const pauseEndMs = Date.now() + 5 * 60_000;
  vi.mocked(fetchRoom).mockResolvedValue(room);
  const pending: BoardStateDto = {
    ...boardState,
    pendingChoices: [
      {
        playerId: 'host-1',
        registerNumber: 1,
        card: 'WEASEL_ROUTINE',
        options: ['TURN_LEFT', 'TURN_RIGHT', 'U_TURN'],
        kind: 'CARD',
        deadline: new Date(Date.now() + 10_000).toISOString(),
      },
    ],
    pauseState: {
      round: 1,
      requestedByPlayerId: 'host-1',
      status: 'PENDING_ACTIVATION',
      votes: { 'host-1': true },
      requestedResumeAtEpochMs: pauseEndMs,
      resumeReadyPlayerIds: [],
      pausedInCurrentRound: false,
    },
  };
  vi.mocked(fetchBoardState).mockResolvedValue(pending);

  render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={vi.fn()} />);
  expect(await screen.findByRole('button', { name: 'Turn Left' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Pause Game' })).toBeDisabled();
  expect(screen.getByText('Pause approved. The game will pause after activation finishes.')).toBeVisible();
  expect(screen.queryByRole('dialog', { name: 'Game Paused' })).not.toBeInTheDocument();

  await act(async () => {
    roomSocket.announceGameUpdate({
      ...pending,
      gameId: room.gameId,
      revision: 2,
      readyPlayers: {},
      pendingChoices: [],
      pauseState: { ...pending.pauseState, status: 'PASSED', pauseEndsAtEpochMs: pauseEndMs, pausedInCurrentRound: true },
    });
  });
  expect(await screen.findByRole('dialog', { name: 'Game Paused' })).toBeInTheDocument();
  expect(screen.queryByRole('complementary', { name: 'Interactive choice timer' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Turn Left' })).not.toBeInTheDocument();
});
