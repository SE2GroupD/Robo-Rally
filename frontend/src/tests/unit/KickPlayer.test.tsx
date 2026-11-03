import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Client } from '@stomp/stompjs';
import type * as RoomApi from '../../features/game/api/roomApi';
import { fetchRoom, KickedError, kickPlayer, RoomRequestError, type JoinedRoom } from '../../features/game/api/roomApi';
import { RoomSession } from '../../features/game/components/room/RoomSession';
import { WebSocketContext } from '../../features/game/hooks/useGlobalSocket';
import { defaultMapLayout } from '../fixtures/mapLayouts';

vi.mock('../../features/game/hooks/useMapCatalog', () => ({
  useMapCatalog: () => ({ maps: [defaultMapLayout], loading: false, error: '', retry: vi.fn() }),
}));
vi.mock('../../features/game/api/roomApi', async (original) => ({
  ...(await original<typeof RoomApi>()),
  fetchRoom: vi.fn(),
  kickPlayer: vi.fn(),
}));
vi.mock('@neondatabase/neon-js/auth', () => ({ createAuthClient: () => ({ getSession: vi.fn() }) }));

const hostRoom: JoinedRoom = {
  gameId: 'g',
  roomCode: 'ABC234',
  playerId: 'host',
  hostPlayerId: 'host',
  status: 'WAITING',
  mapId: 'extra-crispy',
  players: [
    { playerId: 'host', playerName: 'Host', avatarId: 1, startPosition: { x: 0, y: 3 } },
    { playerId: 'guest', playerName: 'Guest', avatarId: 2, startPosition: { x: 1, y: 1 }, robotName: 'Zoom Bot' },
    { playerId: 'third', playerName: 'Third', avatarId: null, startPosition: null },
  ],
};
const guestRoom: JoinedRoom = { ...hostRoom, playerId: 'guest' };
const withoutGuest: JoinedRoom = { ...hostRoom, players: [hostRoom.players[0], hostRoom.players[2]] };

/** A connected STOMP client; `deliver` sends a message to whoever subscribed to that destination. */
function fakeStomp() {
  const handlers = new Map<string, (message: { body: string }) => void>();
  const unsubscribe = vi.fn();
  const client = {
    connected: true,
    subscribe: vi.fn((destination: string, handler: (message: { body: string }) => void) => {
      handlers.set(destination, handler);
      return { unsubscribe };
    }),
  };
  const deliver = (destination: string, event: unknown) =>
    act(() => handlers.get(destination)?.({ body: JSON.stringify(event) }));
  return { client, unsubscribe, deliver };
}

const playerRow = (playerName: string) => screen.getAllByRole('listitem').find((row) => row.textContent?.includes(playerName))!;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(fetchRoom).mockReturnValue(new Promise(() => {}));
});

describe('the host', () => {
  it('can kick every guest but not themselves', () => {
    render(<RoomSession initialRoom={hostRoom} onLeft={vi.fn()} />);

    expect(within(playerRow('Guest')).getByRole('button', { name: 'Kick Guest' })).toBeInTheDocument();
    expect(within(playerRow('Third')).getByRole('button', { name: 'Kick Third' })).toBeInTheDocument();
    expect(within(playerRow('Host')).queryByRole('button', { name: /Kick/ })).not.toBeInTheDocument();
  });

  it('picks a reason, confirms, and the guest leaves the list', async () => {
    vi.mocked(kickPlayer).mockResolvedValue(withoutGuest);
    render(<RoomSession initialRoom={hostRoom} onLeft={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Kick Guest' }));
    const dialog = screen.getByRole('dialog', { name: 'Kick Guest?' });
    expect(within(dialog).getByText('Zoom Bot')).toBeInTheDocument();
    expect(dialog.querySelector('img')).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Inactive' }));
    expect(within(dialog).getByRole('button', { name: 'Inactive' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Inappropriate name' }));
    expect(within(dialog).getByRole('button', { name: 'Inactive' })).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Kick player' }));

    expect(kickPlayer).toHaveBeenCalledWith(hostRoom, 'guest', 'INAPPROPRIATE_NAME');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Kick Guest' })).not.toBeInTheDocument());
    expect(screen.getByText('Third')).toBeInTheDocument();
  });

  it('can kick without a reason, and picking a reason twice clears it', async () => {
    vi.mocked(kickPlayer).mockResolvedValue({ ...hostRoom, players: hostRoom.players.slice(0, 2) });
    render(<RoomSession initialRoom={hostRoom} onLeft={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Kick Third' }));
    const dialog = screen.getByRole('dialog', { name: 'Kick Third?' });
    // No robot yet: a placeholder stands in for the portrait.
    expect(dialog.querySelector('img')).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Other' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Other' }));
    expect(within(dialog).getByRole('button', { name: 'Other' })).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Kick player' }));

    expect(kickPlayer).toHaveBeenCalledWith(hostRoom, 'third', null);
  });

  it('can change their mind with Cancel or Escape', async () => {
    render(<RoomSession initialRoom={hostRoom} onLeft={vi.fn()} />);

    const kickButton = screen.getByRole('button', { name: 'Kick Guest' });
    await userEvent.click(kickButton);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(kickButton).toHaveFocus();

    await userEvent.click(kickButton);
    act(() => {
      screen.getByRole('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(kickPlayer).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Kick Guest' })).toBeInTheDocument();
  });

  it('gets the guest back with an error when the kick fails', async () => {
    vi.mocked(kickPlayer).mockRejectedValue(new RoomRequestError('nope', 409));
    render(<RoomSession initialRoom={hostRoom} onLeft={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Kick Guest' }));
    await userEvent.click(screen.getByRole('button', { name: 'Kick player' }));

    expect(await screen.findByText('Could not kick that player. Please try again.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kick Guest' })).toBeInTheDocument();
  });
});

describe('a guest', () => {
  it('sees no Kick buttons', () => {
    render(<RoomSession initialRoom={guestRoom} onLeft={vi.fn()} />);

    expect(screen.queryByRole('button', { name: /^Kick/ })).not.toBeInTheDocument();
  });

  it('is told the reason the moment the host kicks them, and goes back to the menu', async () => {
    const { client, unsubscribe, deliver } = fakeStomp();
    const onLeft = vi.fn();
    const { unmount } = render(
      <WebSocketContext.Provider value={client as unknown as Client}>
        <RoomSession initialRoom={guestRoom} onLeft={onLeft} />
      </WebSocketContext.Provider>,
    );
    expect(client.subscribe).toHaveBeenCalledWith('/topic/room/g/kicked', expect.any(Function));

    // Someone else being kicked changes nothing here.
    deliver('/topic/room/g/kicked', { playerId: 'third', reason: 'INACTIVE' });
    expect(screen.queryByText('Removed from the room')).not.toBeInTheDocument();

    deliver('/topic/room/g/kicked', { playerId: 'guest', reason: 'NOT_READY' });
    expect(screen.getByRole('heading', { name: 'Removed from the room' })).toBeInTheDocument();
    expect(screen.getByText('You were not ready in time.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Leave Room' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Back to Menu' }));
    expect(onLeft).toHaveBeenCalledOnce();
    unmount();
    expect(unsubscribe).toHaveBeenCalled();
  });

  it('learns about the kick from the next room refresh when the live update is missed', async () => {
    vi.mocked(fetchRoom).mockRejectedValue(new KickedError('INAPPROPRIATE_NAME'));
    render(<RoomSession initialRoom={guestRoom} onLeft={vi.fn()} />);

    expect(await screen.findByText('Your name was not appropriate.')).toBeInTheDocument();
  });

  it('reads a reason it does not know as no reason', () => {
    const { client, deliver } = fakeStomp();
    render(
      <WebSocketContext.Provider value={client as unknown as Client}>
        <RoomSession initialRoom={guestRoom} onLeft={vi.fn()} />
      </WebSocketContext.Provider>,
    );
    deliver('/topic/room/g/kicked', { playerId: 'guest', reason: 'SOMETHING_NEW' });

    expect(screen.getByText('The host did not give a reason.')).toBeInTheDocument();
  });

  it('is told the room is gone, not kicked, when the host closes it', async () => {
    vi.mocked(fetchRoom).mockRejectedValue(new RoomRequestError('gone', 403));
    render(<RoomSession initialRoom={guestRoom} onLeft={vi.fn()} />);

    expect(await screen.findByText('This room has closed, or you are no longer a participant.')).toBeInTheDocument();
  });
});
