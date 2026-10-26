import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type * as RoomApi from '../../features/game/api/gameApi';
import { fetchRoom, updateRoomSetup, type JoinedRoom } from '../../features/game/api/gameApi';
import { RoomSession } from '../../features/game/components/room/RoomSession';
import { MapSelection } from '../../features/game/components/room/map-selection/MapSelection';
import { defaultMapLayout } from '../fixtures/mapLayouts';

const secondMap = { ...defaultMapLayout, id: 'second', name: 'Second Course' };

vi.mock('../../features/game/hooks/useMapCatalog', () => ({
  useMapCatalog: () => ({ maps: [defaultMapLayout, secondMap], loading: false, error: '', retry: vi.fn() }),
}));
vi.mock('../../features/game/api/gameApi', async (original) => ({
  ...(await original<typeof RoomApi>()),
  fetchRoom: vi.fn(),
  updateRoomSetup: vi.fn(),
}));
vi.mock('@neondatabase/neon-js/auth', () => ({ createAuthClient: () => ({ getSession: vi.fn() }) }));

const room: JoinedRoom = {
  gameId: 'g',
  roomCode: 'ABC234',
  playerId: 'host',
  hostPlayerId: 'host',
  status: 'WAITING',
  mapId: 'extra-crispy',
  players: [
    { playerId: 'host', playerName: 'Host', avatarId: 1, startPosition: { x: 0, y: 3 } },
    { playerId: 'guest', playerName: 'Guest', avatarId: null, startPosition: { x: 1, y: 1 } },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(fetchRoom).mockReturnValue(new Promise(() => {}));
});

it('sends the host’s map change and start-tile pick to the server', async () => {
  vi.mocked(updateRoomSetup).mockResolvedValue(room);
  render(<RoomSession initialRoom={room} onLeft={vi.fn()} />);

  await userEvent.click(screen.getByRole('button', { name: 'Next map' }));
  expect(updateRoomSetup).toHaveBeenLastCalledWith(room, 'map', { mapId: 'second' });

  // The marker drawn on the map preview is a second way to pick a tile.
  await userEvent.click(screen.getAllByRole('button', { name: 'Start 3 · Available' })[0]);
  await waitFor(() => expect(updateRoomSetup).toHaveBeenCalledTimes(2));
  expect(vi.mocked(updateRoomSetup).mock.calls[1]).toEqual([
    room,
    'start-tile',
    { mapId: 'extra-crispy', position: expect.any(Object) },
  ]);
});

it('shows guests that the host chooses the course, plus any setup error', () => {
  render(
    <MapSelection
      room={{ ...room, playerId: 'guest' }}
      disabled={false}
      error="That tile was just taken."
      onMap={vi.fn()}
      onStart={vi.fn()}
    />,
  );
  expect(screen.getByText('The host chooses the course.')).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('That tile was just taken.');
  // The guest sees the host's tile by name and their own as "You".
  expect(screen.getAllByRole('button', { name: /· Host$/ })[0]).toBeDisabled();
  expect(screen.getAllByRole('button', { name: /· You$/ })[0]).toHaveAttribute('aria-pressed', 'true');
});
