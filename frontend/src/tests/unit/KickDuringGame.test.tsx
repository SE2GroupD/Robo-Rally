import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type * as GameApi from '../../features/game/api/gameApi';
import type * as RoomApi from '../../features/game/api/roomApi';
import { fetchBoardState } from '../../features/game/api/gameApi';
import { fetchRoom, KickedError, kickPlayer, leaveRoom, type JoinedRoom } from '../../features/game/api/roomApi';
import { GamePage } from '../../features/game/pages/GamePage';
import type { BoardStateDto } from '../../features/game/types/GameStateDto';

vi.mock('../../features/game/api/gameApi', async (original) => {
  const { createGameApiMock } = await import('../fixtures/gameStream');
  return { ...createGameApiMock(await original<typeof GameApi>()) };
});
vi.mock('../../features/game/hooks/useGlobalSocket', async () => {
  const { createTestSocket } = await import('../fixtures/gameStream');
  const { client } = createTestSocket();
  return { useGlobalSocket: () => client };
});
vi.mock('../../features/game/api/roomApi', async (original) => ({
  ...(await original<typeof RoomApi>()),
  fetchRoom: vi.fn(),
  kickPlayer: vi.fn(),
  leaveRoom: vi.fn(),
}));
vi.mock('../../features/game/components/map/Map', () => ({ Map: () => <div>Game board</div> }));
vi.mock('../../features/game/components/programming/ProgrammingPhase', () => ({
  ProgrammingPhase: ({ round, completed }: { round: number | null; completed?: boolean }) => (
    <div>{`round-${round}${completed ? ' completed' : ''}`}</div>
  ),
}));
vi.mock('@neondatabase/neon-js/auth', () => ({ createAuthClient: () => ({ getSession: vi.fn() }) }));

const players: JoinedRoom['players'] = [
  { playerId: 'host', playerName: 'Host', avatarId: 1 },
  { playerId: 'guest', playerName: 'Guest', avatarId: 2, robotName: 'Zoom Bot' },
  { playerId: 'third', playerName: 'Third', avatarId: 3 },
];
const hostRoom: JoinedRoom = {
  gameId: 'g',
  roomCode: 'ABC234',
  playerId: 'host',
  hostPlayerId: 'host',
  status: 'STARTED',
  players,
};
const guestRoom: JoinedRoom = { ...hostRoom, playerId: 'guest' };
const boardState: BoardStateDto = {
  winner: null,
  gameId: 'g',
  width: 12,
  height: 12,
  robots: [],
  tiles: [],
  round: 1,
  lockedInPlayerIds: [],
  checkpointProgress: players.map(({ playerId }) => ({ playerId, nextCheckpoint: 1, completedCheckpoints: [] })),
  totalCheckpoints: 4,
  lastResolution: null,
  pendingChoices: [],
};

const renderGame = (room: JoinedRoom, onBack = vi.fn()) =>
  render(<GamePage room={room} isStarting={false} error="" onRetry={vi.fn()} onBack={onBack} />);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(fetchRoom).mockReturnValue(new Promise(() => {}));
  vi.mocked(fetchBoardState).mockResolvedValue(boardState);
});

describe('the host during the race', () => {
  it('kicks a player with a reason and the race goes on without them', async () => {
    vi.mocked(kickPlayer).mockResolvedValue({ ...hostRoom, players: [players[0], players[2]] });
    renderGame(hostRoom);
    const standings = await screen.findByRole('complementary', { name: 'Race standings' });
    expect(within(standings).queryByRole('button', { name: 'Kick Host' })).not.toBeInTheDocument();

    await userEvent.click(within(standings).getByRole('button', { name: 'Kick Guest' }));
    const dialog = screen.getByRole('dialog', { name: 'Kick Guest?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Not ready' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Kick player' }));

    expect(kickPlayer).toHaveBeenCalledWith(hostRoom, 'guest', 'NOT_READY');
    await waitFor(() => expect(within(standings).queryByRole('button', { name: 'Kick Guest' })).not.toBeInTheDocument());
    expect(within(standings).getByRole('button', { name: 'Kick Third' })).toBeInTheDocument();
    expect(screen.getByText('round-1')).toBeInTheDocument();
  });

  it('can cancel a kick', async () => {
    renderGame(hostRoom);

    await userEvent.click(await screen.findByRole('button', { name: 'Kick Third' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(kickPlayer).not.toHaveBeenCalled();
  });

  it('sees the battle stop when the last other pilot is gone, and goes back to the menu', async () => {
    vi.mocked(fetchBoardState).mockResolvedValue({ ...boardState, stopped: true });
    vi.mocked(leaveRoom).mockResolvedValue(undefined);
    const onBack = vi.fn();
    renderGame({ ...hostRoom, players: [players[0]] }, onBack);

    const dialog = await screen.findByRole('dialog', { name: 'Battle stopped' });
    expect(dialog).toHaveAccessibleDescription('Not enough pilots are left to race. A battle needs at least 2 players.');
    expect(screen.getByText('round-null completed')).toBeInTheDocument();
    // Escape does not close it: there is no race left to go back to.
    act(() => {
      dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    });
    expect(dialog).toHaveAttribute('open');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Back to Menu' }));
    await waitFor(() => expect(onBack).toHaveBeenCalledOnce());
  });

  it('is told when leaving a stopped battle fails', async () => {
    vi.mocked(fetchBoardState).mockResolvedValue({ ...boardState, stopped: true });
    vi.mocked(leaveRoom).mockRejectedValue(new Error('offline'));
    const onBack = vi.fn();
    renderGame({ ...hostRoom, players: [players[0]] }, onBack);

    const dialog = await screen.findByRole('dialog', { name: 'Battle stopped' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Back to Menu' }));

    expect(await within(dialog).findByText('Could not leave. Please try again.')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Return to menu anyway' }));
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('cannot kick once the race is won', async () => {
    vi.mocked(fetchBoardState).mockResolvedValue({ ...boardState, winner: { playerId: 'third' } });
    renderGame(hostRoom);

    await screen.findByText(/round-null/);
    expect(screen.queryByRole('button', { name: /^Kick/ })).not.toBeInTheDocument();
  });
});

describe('a guest during the race', () => {
  it('sees no Kick buttons', async () => {
    renderGame(guestRoom);

    await screen.findByText('round-1');
    expect(screen.queryByRole('button', { name: /^Kick/ })).not.toBeInTheDocument();
  });

  it('is shown why they were kicked and can go back to the menu', async () => {
    vi.mocked(fetchRoom).mockRejectedValue(new KickedError('INACTIVE'));
    const onBack = vi.fn();
    renderGame(guestRoom, onBack);

    expect(await screen.findByRole('heading', { name: 'Removed from the room' })).toBeInTheDocument();
    expect(screen.getByText('You were inactive for too long.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Back to Menu' }));
    expect(onBack).toHaveBeenCalledOnce();
  });
});
