import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type * as RoomApi from '../../features/game/api/roomApi';
import {
  joinPublicRoom,
  joinRoom,
  listPublicRooms,
  rejoinPublicRoom,
  RoomFullError,
  type JoinedRoom,
  type PublicRoom,
} from '../../features/game/api/roomApi';
import { JoinBattlePage } from '../../features/game/pages/JoinBattlePage';
import { createTestSocket } from '../fixtures/gameStream';

vi.mock('../../features/game/api/roomApi', async (original) => ({
  ...(await original<typeof RoomApi>()),
  listPublicRooms: vi.fn(),
  joinPublicRoom: vi.fn(),
  rejoinPublicRoom: vi.fn(),
  joinRoom: vi.fn(),
}));

const socket = vi.hoisted(() => ({ current: null as unknown }));
vi.mock('../../features/game/hooks/useGlobalSocket', () => ({ useGlobalSocket: () => socket.current }));

vi.mock('@neondatabase/neon-js/auth', () => ({ createAuthClient: () => ({ getSession: vi.fn() }) }));

const friday: PublicRoom = {
  gameId: 'g1',
  roomName: 'Friday Race',
  hostPlayerName: 'Ada',
  playerCount: 2,
  maxPlayers: 6,
  status: 'OPEN',
  mine: false,
};
const monday: PublicRoom = {
  ...friday,
  gameId: 'g2',
  roomName: 'Monday Mayhem',
  hostPlayerName: 'Bob',
  playerCount: 1,
};
const joined: JoinedRoom = {
  gameId: 'g1',
  roomCode: 'ABCDEF',
  playerId: 'me',
  hostPlayerId: 'host',
  status: 'WAITING',
  players: [
    { playerId: 'host', playerName: 'Ada', avatarId: null },
    { playerId: 'me', playerName: 'Pilot', avatarId: null },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  socket.current = null;
  vi.mocked(listPublicRooms).mockResolvedValue([]);
});

describe('JoinBattlePage public battles', () => {
  function renderPage(onJoined = vi.fn(), onBack = vi.fn()) {
    render(
      <MemoryRouter>
        <JoinBattlePage username="Pilot" room={null} onBack={onBack} onJoined={onJoined} />
      </MemoryRouter>,
    );
    return { onJoined, onBack };
  }

  it('lists the public rooms waiting for players', async () => {
    vi.mocked(listPublicRooms).mockResolvedValue([friday, monday]);
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Friday Race' })).toBeInTheDocument();
    expect(screen.getByText('Host: Ada · 2 / 6 pilots')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Monday Mayhem' })).toBeInTheDocument();
  });

  it('shows full rooms without a way to join them', async () => {
    vi.mocked(listPublicRooms).mockResolvedValue([{ ...friday, playerCount: 4, maxPlayers: 4, status: 'FULL' }]);
    renderPage();

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'FULL');
    expect(await screen.findByText('Host: Ada · 4 / 4 pilots')).toBeInTheDocument();
    expect(screen.getByText('Full', { selector: 'span' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Join' })).not.toBeInTheDocument();
  });

  it('filters ongoing and finished games and rejoins only as a member', async () => {
    const started: JoinedRoom = { ...joined, status: 'STARTED' };
    vi.mocked(listPublicRooms).mockResolvedValue([
      { ...friday, status: 'STARTED', mine: true },
      { ...monday, status: 'FINISHED' },
      { ...friday, gameId: 'g3', roomName: 'Open Race' },
    ]);
    vi.mocked(rejoinPublicRoom).mockResolvedValue(started);
    const { onJoined } = renderPage();

    const filter = screen.getByRole('combobox', { name: 'Status' });
    expect(filter).toHaveValue('OPEN');
    expect(await screen.findByRole('heading', { name: 'Open Race' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Friday Race' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Monday Mayhem' })).not.toBeInTheDocument();
    await userEvent.selectOptions(filter, 'ALL');
    expect(screen.getByText('Mine')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Monday Mayhem' })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'FINISHED');
    expect(screen.getByRole('heading', { name: 'Monday Mayhem' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Join|Rejoin)$/i })).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'STARTED');
    expect(screen.queryByRole('heading', { name: 'Monday Mayhem' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Rejoin' }));
    expect(rejoinPublicRoom).toHaveBeenCalledWith('g1');
    expect(joinPublicRoom).not.toHaveBeenCalled();
    expect(onJoined).toHaveBeenCalledWith(started);
  });

  it('says when there are no rooms, and refreshes on request', async () => {
    vi.mocked(listPublicRooms).mockResolvedValueOnce([]).mockResolvedValueOnce([friday]);
    renderPage();

    expect(await screen.findByText('No public rooms.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByRole('heading', { name: 'Friday Race' })).toBeInTheDocument();
  });

  it('reloads the list when the server announces a change, without any timer', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { client, emitTo } = createTestSocket();
    socket.current = client;
    vi.mocked(listPublicRooms).mockResolvedValueOnce([]).mockResolvedValue([monday]);
    renderPage();
    expect(await screen.findByText('No public rooms.')).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(20000));
    expect(listPublicRooms).toHaveBeenCalledTimes(1);

    await act(async () => emitTo('/public-rooms', {}));
    expect(await screen.findByRole('heading', { name: 'Monday Mayhem' })).toBeInTheDocument();
    expect(listPublicRooms).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('asks for the list every five seconds while the WebSocket is down', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(listPublicRooms).mockResolvedValueOnce([]).mockResolvedValue([monday]);
    renderPage();
    expect(await screen.findByText('No public rooms.')).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(await screen.findByRole('heading', { name: 'Monday Mayhem' })).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('shows loading errors, with a fallback for unknown failures', async () => {
    vi.mocked(listPublicRooms).mockRejectedValueOnce(new Error('Server down')).mockRejectedValueOnce('boom');
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Server down');
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not load public rooms.'));
  });

  it('joins a room and hands it to the app', async () => {
    vi.mocked(listPublicRooms).mockResolvedValue([friday, monday]);
    let finish: (room: JoinedRoom) => void = () => {};
    vi.mocked(joinPublicRoom).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { onJoined } = renderPage();

    await userEvent.click((await screen.findAllByRole('button', { name: 'Join' }))[0]);
    expect(screen.getByRole('button', { name: 'Joining…' })).toBeDisabled();
    // Other joins and leaving are blocked while the request runs.
    expect(screen.getByRole('button', { name: 'Join' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Back to Menu' })).toBeDisabled();

    await act(async () => finish(joined));
    expect(joinPublicRoom).toHaveBeenCalledWith('g1', 'Pilot');
    expect(onJoined).toHaveBeenCalledWith(joined);
  });

  it('reloads the list after a failed join so the player can pick again', async () => {
    vi.mocked(listPublicRooms).mockResolvedValueOnce([friday]).mockResolvedValue([monday]);
    vi.mocked(joinPublicRoom)
      .mockRejectedValueOnce(new Error('This room is full or has already started.'))
      .mockRejectedValueOnce(42);
    const { onJoined } = renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Join' }));
    expect(await screen.findByRole('heading', { name: 'Monday Mayhem' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Friday Race' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Join' }));
    await waitFor(() => expect(listPublicRooms).toHaveBeenCalledTimes(3));
    expect(onJoined).not.toHaveBeenCalled();
  });

  it('keeps the reason a join failed visible after the list reloads', async () => {
    vi.mocked(listPublicRooms)
      .mockResolvedValueOnce([friday])
      .mockResolvedValue([{ ...friday, status: 'FINISHED' }]);
    vi.mocked(joinPublicRoom).mockRejectedValue(new Error('This game has already finished.'));
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Join' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This game has already finished.');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'FINISHED');
    expect(await screen.findByText('Finished', { selector: 'span' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Join' })).not.toBeInTheDocument();
  });

  it('keeps the latest status when room refreshes finish out of order', async () => {
    const { client, emitTo } = createTestSocket();
    socket.current = client;
    let completeOldRequest!: (value: PublicRoom[]) => void;
    vi.mocked(listPublicRooms)
      .mockResolvedValueOnce([friday])
      .mockReturnValueOnce(new Promise((resolve) => (completeOldRequest = resolve)))
      .mockResolvedValueOnce([{ ...friday, status: 'STARTED' }]);
    renderPage();

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'ALL');
    expect(await screen.findByRole('button', { name: 'Join' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await act(async () => emitTo('/public-rooms', {}));
    expect(screen.getByText('Started', { selector: 'span' })).toBeInTheDocument();

    await act(async () => completeOldRequest([friday]));
    expect(screen.getByText('Started', { selector: 'span' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Join' })).not.toBeInTheDocument();
  });

  it('goes back to the menu', async () => {
    vi.mocked(listPublicRooms).mockResolvedValue([]);
    const { onBack } = renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Back to Menu' }));
    expect(onBack).toHaveBeenCalled();
  });
});

describe('JoinBattlePage', () => {
  function renderPage(onJoined = vi.fn()) {
    render(
      <MemoryRouter>
        <JoinBattlePage username="Pilot" room={null} onJoined={onJoined} onBack={vi.fn()} />
      </MemoryRouter>,
    );
    return onJoined;
  }

  it('asks for a code before calling the server', async () => {
    renderPage();
    await userEvent.type(screen.getByLabelText('Room code'), '   ');
    await userEvent.click(screen.getByRole('button', { name: 'Join Private Room' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Enter a room code.');
    expect(joinRoom).not.toHaveBeenCalled();
    // Typing again clears the error.
    await userEvent.type(screen.getByLabelText('Room code'), 'A');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('joins with the trimmed code', async () => {
    vi.mocked(joinRoom).mockResolvedValue(joined);
    const onJoined = renderPage();
    await userEvent.type(screen.getByLabelText('Room code'), ' abcdef ');
    await userEvent.click(screen.getByRole('button', { name: 'Join Private Room' }));

    expect(joinRoom).toHaveBeenCalledWith('abcdef', 'Pilot');
    expect(onJoined).toHaveBeenCalledWith(joined);
  });

  it('shows the server message, but hides raw parse errors', async () => {
    vi.mocked(joinRoom).mockRejectedValueOnce(new Error('This room is not accepting players.'));
    vi.mocked(joinRoom).mockRejectedValueOnce(new SyntaxError('Unexpected token <'));
    renderPage();
    await userEvent.type(screen.getByLabelText('Room code'), 'ABCDEF');

    await userEvent.click(screen.getByRole('button', { name: 'Join Private Room' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This room is not accepting players.');

    await userEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not join the room. Please try again.'));
  });

  it('calls out a full arena, and still lets the pilot try again', async () => {
    vi.mocked(joinRoom).mockRejectedValueOnce(new RoomFullError(4, 4)).mockResolvedValueOnce(joined);
    const onJoined = renderPage();
    await userEvent.type(screen.getByLabelText('Room code'), 'ABCDEF');
    await userEvent.click(screen.getByRole('button', { name: 'Join Private Room' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("Arena's full!");
    expect(alert).toHaveTextContent('All seats are taken. Ask the host to make room, or find another battle.');

    await userEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(onJoined).toHaveBeenCalledWith(joined);
  });

  it('does not send the pilot to the host when the arena is at its six-seat maximum', async () => {
    vi.mocked(joinRoom).mockRejectedValueOnce(new RoomFullError(6, 6));
    renderPage();
    await userEvent.type(screen.getByLabelText('Room code'), 'ABCDEF');
    await userEvent.click(screen.getByRole('button', { name: 'Join Private Room' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("Arena's full!");
    expect(alert).toHaveTextContent('All seats are taken. Find another battle.');
    expect(alert).not.toHaveTextContent('Ask the host');
  });

  it('titles other join failures differently from a full arena', async () => {
    vi.mocked(joinRoom).mockRejectedValueOnce(new Error('Could not find that room. Check the code with your host.'));
    renderPage();
    await userEvent.type(screen.getByLabelText('Room code'), 'ABCDEF');
    await userEvent.click(screen.getByRole('button', { name: 'Join Private Room' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("Can't join this room");
    expect(alert).not.toHaveTextContent("Arena's full!");
  });

  it('ignores a second submit while joining', async () => {
    let finish: (room: JoinedRoom) => void = () => {};
    vi.mocked(joinRoom).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    renderPage();
    await userEvent.type(screen.getByLabelText('Room code'), 'ABCDEF');
    await userEvent.click(screen.getByRole('button', { name: 'Join Private Room' }));
    expect(screen.getByText('Joining room…')).toBeInTheDocument();

    screen.getByRole('button', { name: 'Join Private Room' }).closest('form')!.requestSubmit();
    await act(async () => finish(joined));
    expect(joinRoom).toHaveBeenCalledTimes(1);
  });
});
