import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type * as RoomApi from '../../features/game/api/roomApi';
import {
  fetchRoom,
  RoomRequestError,
  setMaxPlayers,
  setRobotName,
  updateRoomSetup,
  type JoinedRoom,
} from '../../features/game/api/roomApi';
import { RoomSession } from '../../features/game/components/room/RoomSession';
import { RANDOM_ROBOT_NAMES } from '../../features/game/data/robotNames';
import { MapSelection } from '../../features/game/components/room/map-selection/MapSelection';
import { defaultMapLayout } from '../fixtures/mapLayouts';

const secondMap = { ...defaultMapLayout, id: 'second', name: 'Second Course' };

vi.mock('../../features/game/hooks/useMapCatalog', () => ({
  useMapCatalog: () => ({ maps: [defaultMapLayout, secondMap], loading: false, error: '', retry: vi.fn() }),
}));
vi.mock('../../features/game/api/roomApi', async (original) => ({
  ...(await original<typeof RoomApi>()),
  fetchRoom: vi.fn(),
  setMaxPlayers: vi.fn(),
  setRobotName: vi.fn(),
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

/** The lobby row of the player whose name is shown in it. */
const playerRow = (playerName: string) => screen.getAllByRole('listitem').find((row) => row.textContent?.includes(playerName))!;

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

it('shows everyone the player count against the limit', () => {
  render(<RoomSession initialRoom={{ ...room, playerId: 'guest', maxPlayers: 4 }} onLeft={vi.fn()} />);
  expect(screen.getByLabelText('2 of 4 players')).toHaveTextContent('2 / 4');
  expect(screen.getAllByText('Open seat')).toHaveLength(2);
  // Only the host can change the limit.
  expect(screen.queryByRole('heading', { name: 'Squad size' })).not.toBeInTheDocument();
});

it('counts against six players when the server sends no limit', () => {
  render(<RoomSession initialRoom={room} onLeft={vi.fn()} />);
  expect(screen.getByLabelText('2 of 6 players')).toHaveTextContent('2 / 6');
});

it('lets the host change the limit, but not below the players in the room', async () => {
  const limited = { ...room, maxPlayers: 3 };
  vi.mocked(setMaxPlayers).mockResolvedValue(limited);
  render(<RoomSession initialRoom={{ ...room, maxPlayers: 6 }} onLeft={vi.fn()} />);

  // Two players are in, so a limit of 2 is the lowest choice.
  expect(screen.getByRole('button', { name: '2 players' })).toBeEnabled();
  await userEvent.click(screen.getByRole('button', { name: '6 players' }));
  expect(setMaxPlayers).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole('button', { name: '3 players' }));
  expect(setMaxPlayers).toHaveBeenCalledWith(expect.objectContaining({ maxPlayers: 6 }), 3);
  await waitFor(() => expect(screen.getByLabelText('2 of 3 players')).toBeInTheDocument());
  expect(screen.getByRole('button', { name: '3 players' })).toHaveAttribute('aria-pressed', 'true');
});

it('disables limits below the current player count', () => {
  const crowded = {
    ...room,
    maxPlayers: 4,
    players: [...room.players, { playerId: 'third', playerName: 'Third', avatarId: null }],
  };
  render(<RoomSession initialRoom={crowded} onLeft={vi.fn()} />);
  expect(screen.getByRole('button', { name: '2 players' })).toBeDisabled();
  expect(screen.getByRole('button', { name: '3 players' })).toBeEnabled();
});

it('explains why a limit change was rejected', async () => {
  vi.mocked(setMaxPlayers)
    .mockRejectedValueOnce(new RoomRequestError('Conflict', 409))
    .mockRejectedValueOnce(new Error('offline'));
  render(<RoomSession initialRoom={{ ...room, maxPlayers: 6 }} onLeft={vi.fn()} />);

  await userEvent.click(screen.getByRole('button', { name: '2 players' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('The limit cannot be lower than the players already in the room.');
  await userEvent.click(screen.getByRole('button', { name: '4 players' }));
  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent('Could not change the player limit. Please try again.'),
  );
});

it('shows each player together with their robot name', () => {
  render(
    <RoomSession
      initialRoom={{ ...room, players: [{ ...room.players[0], robotName: 'Smash Bot' }, room.players[1]] }}
      onLeft={vi.fn()}
    />,
  );
  // The robot name leads the row, in front of the smaller player name.
  expect(playerRow('Host')).toHaveTextContent(/^Smash BotHost/);
  expect(screen.getAllByText('Smash Bot')[0]).toHaveClass('text-hazard');
  // Without a robot name, the row starts with the player name.
  expect(playerRow('Guest')).toHaveTextContent(/^\?GuestGuest/);
});

it('renames the robot and shows the saved name', async () => {
  const named = { ...room, players: [{ ...room.players[0], robotName: 'Hammer Bot' }, room.players[1]] };
  vi.mocked(setRobotName).mockResolvedValue({
    ...named,
    players: [{ ...named.players[0], robotName: 'Rusty' }, named.players[1]],
  });
  render(<RoomSession initialRoom={named} onLeft={vi.fn()} />);

  const input = screen.getByRole('textbox', { name: 'Robot name' });
  expect(input).toHaveValue('Hammer Bot');
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  await userEvent.clear(input);
  await userEvent.type(input, ' Rusty {Enter}');

  expect(setRobotName).toHaveBeenCalledWith(named, ' Rusty ');
  await waitFor(() => expect(playerRow('Host')).toHaveTextContent(/^RustyHost/));
  expect(screen.getByRole('textbox', { name: 'Robot name' })).toHaveValue('Rusty');
});

it('explains why a robot name was rejected', async () => {
  vi.mocked(setRobotName)
    .mockRejectedValueOnce(new RoomRequestError('Bad request', 400))
    .mockRejectedValueOnce(new RoomRequestError('Conflict', 409))
    .mockRejectedValueOnce(new Error('offline'));
  render(<RoomSession initialRoom={room} onLeft={vi.fn()} />);

  const input = screen.getByRole('textbox', { name: 'Robot name' });
  await userEvent.type(input, '   ');
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Robot name must be 1 to 20 characters.');
  expect(input).toHaveAccessibleDescription('Robot name must be 1 to 20 characters. 0/20');

  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Another robot in this room already has that name.'));
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not rename your robot. Please try again.'));
});

it('shows the chosen robot on a nameplate with a live character count', async () => {
  render(<RoomSession initialRoom={room} onLeft={vi.fn()} />);
  const nameplate = screen.getByTestId('robot-nameplate');
  expect(nameplate.querySelector('img')).toBeInTheDocument();

  const input = screen.getByRole('textbox', { name: 'Robot name' });
  await userEvent.type(input, '  Rusty  ');
  expect(screen.getByText('5/20')).not.toHaveClass('text-red-400');
  await userEvent.type(input, 'x'.repeat(14));
  expect(screen.getByText('21/20')).toHaveClass('text-red-400');
});

it('picks a random name without saving it, and shows every name before repeating one', async () => {
  render(<RoomSession initialRoom={room} onLeft={vi.fn()} />);
  const input = screen.getByRole('textbox', { name: 'Robot name' });
  const dice = screen.getByRole('button', { name: 'Pick a random name' });

  const picked: string[] = [];
  for (let i = 0; i < RANDOM_ROBOT_NAMES.length; i++) {
    fireEvent.click(dice);
    picked.push((input as HTMLInputElement).value);
  }
  expect([...picked].sort()).toEqual([...RANDOM_ROBOT_NAMES].sort());

  // A new round starts, but never with the name already in the box.
  await userEvent.click(dice);
  expect(input).not.toHaveValue(picked.at(-1));
  expect(RANDOM_ROBOT_NAMES).toContain((input as HTMLInputElement).value);
  expect(setRobotName).not.toHaveBeenCalled();
});

it('asks for a robot before its name can be changed', () => {
  render(<RoomSession initialRoom={{ ...room, playerId: 'guest' }} onLeft={vi.fn()} />);
  expect(screen.getByText('Pick a robot above first, then give it a name.')).toBeInTheDocument();
  expect(screen.getByTestId('robot-nameplate').querySelector('img')).toBeNull();
  expect(screen.getByRole('textbox', { name: 'Robot name' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Pick a random name' })).toBeDisabled();
});

it('lights up the nameplate when a new name is saved', async () => {
  vi.mocked(setRobotName).mockResolvedValue({
    ...room,
    players: [{ ...room.players[0], robotName: 'Rusty' }, room.players[1]],
  });
  render(<RoomSession initialRoom={room} onLeft={vi.fn()} />);
  expect(screen.getByTestId('robot-nameplate')).not.toHaveClass('robot-nameplate-saved');

  await userEvent.type(screen.getByRole('textbox', { name: 'Robot name' }), 'Rusty{Enter}');
  await waitFor(() => expect(screen.getByTestId('robot-nameplate')).toHaveClass('robot-nameplate-saved'));
});

it('never offers a name another robot already has', async () => {
  const named = {
    ...room,
    players: [
      { ...room.players[0], robotName: 'Hammer Bot' },
      { ...room.players[1], robotName: 'Bolt Bandit' },
    ],
  };
  render(<RoomSession initialRoom={named} onLeft={vi.fn()} />);
  const input = screen.getByRole('textbox', { name: 'Robot name' });

  const dice = screen.getByRole('button', { name: 'Pick a random name' });
  for (let i = 0; i < RANDOM_ROBOT_NAMES.length; i++) {
    fireEvent.click(dice);
    expect(input).not.toHaveValue('Bolt Bandit');
  }

  await userEvent.clear(input);
  await userEvent.type(input, ' bolt BANDIT ');
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(input).toHaveAccessibleDescription(expect.stringContaining('Another robot in this room is already called bolt BANDIT.'));
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
});

it('offers around 100 distinct random names that all fit the limit', () => {
  expect(RANDOM_ROBOT_NAMES).toHaveLength(100);
  expect(new Set(RANDOM_ROBOT_NAMES.map((name) => name.toLowerCase())).size).toBe(100);
  expect(RANDOM_ROBOT_NAMES.every((name) => name.length >= 1 && name.length <= 20)).toBe(true);
});
