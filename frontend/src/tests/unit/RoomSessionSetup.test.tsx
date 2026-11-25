import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type * as RoomApi from '../../features/game/api/roomApi';
import {
  fetchRoom,
  RoomRequestError,
  selectRobot,
  setMaxPlayers,
  setRoomVisibility,
  setRobotName,
  suggestRobotName,
  updateRoomSetup,
  type JoinedRoom,
} from '../../features/game/api/roomApi';
import { RoomSession } from '../../features/game/components/room/RoomSession';
import { WebSocketContext } from '../../features/game/hooks/useGlobalSocket';
import type { Client } from '@stomp/stompjs';
import { MapSelection } from '../../features/game/components/room/map-selection/MapSelection';
import { PlayerSection } from '../../features/game/components/room/player-section/PlayerSection';
import { defaultMapLayout } from '../fixtures/mapLayouts';

const secondMap = { ...defaultMapLayout, id: 'second', name: 'Second Course' };

vi.mock('../../features/game/hooks/useMapCatalog', () => ({
  useMapCatalog: () => ({ maps: [defaultMapLayout, secondMap], loading: false, error: '', retry: vi.fn() }),
}));
vi.mock('../../features/game/api/roomApi', async (original) => ({
  ...(await original<typeof RoomApi>()),
  fetchRoom: vi.fn(),
  selectRobot: vi.fn(),
  setMaxPlayers: vi.fn(),
  setRoomVisibility: vi.fn(),
  setRobotName: vi.fn(),
  suggestRobotName: vi.fn(),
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

/** A connected STOMP client whose room broadcasts the test delivers by hand. */
function fakeStomp() {
  const handlers: ((message: { body: string }) => void)[] = [];
  const unsubscribe = vi.fn();
  const client = {
    connected: true,
    subscribe: vi.fn((_destination: string, handler: (message: { body: string }) => void) => {
      handlers.push(handler);
      return { unsubscribe };
    }),
  };
  const deliver = (event: unknown) => act(() => handlers.forEach((handler) => handler({ body: JSON.stringify(event) })));
  return { client, unsubscribe, deliver };
}

/** The lobby row of the player whose name is shown in it. */
const playerRow = (playerName: string) => screen.getAllByRole('listitem').find((row) => row.textContent?.includes(playerName))!;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(fetchRoom).mockReturnValue(new Promise(() => {}));
});

/** A server reply the test settles by hand. */
function pendingReply() {
  let resolve!: (room: JoinedRoom) => void;
  let reject!: (cause: unknown) => void;
  const promise = new Promise<JoinedRoom>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return {
    promise,
    resolve: (value: JoinedRoom) => act(async () => resolve(value)),
    reject: (cause: unknown) => act(async () => reject(cause)),
  };
}

it('shows a choice right away, with no busy notice, and undoes it if the server refuses', async () => {
  const reply = pendingReply();
  vi.mocked(setMaxPlayers).mockReturnValue(reply.promise);
  render(<RoomSession initialRoom={{ ...room, maxPlayers: 6 }} onLeft={vi.fn()} />);

  await userEvent.click(screen.getByRole('button', { name: '4 players' }));
  expect(screen.getByRole('button', { name: '4 players' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByLabelText('2 of 4 players')).toBeInTheDocument();
  expect(screen.queryByText('Updating room…')).not.toBeInTheDocument();

  await reply.reject(new Error('offline'));
  expect(screen.getByRole('button', { name: '6 players' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('alert')).toHaveTextContent('Could not change the player limit. Please try again.');
});

it('previews visibility, robot, start tile and map picks before the server answers', async () => {
  render(<RoomSession initialRoom={room} onLeft={vi.fn()} />);
  let reply = pendingReply();
  const next = () => {
    reply = pendingReply();
    return reply.promise;
  };
  vi.mocked(setRoomVisibility).mockImplementation(next);
  vi.mocked(selectRobot).mockImplementation(next);
  vi.mocked(updateRoomSetup).mockImplementation(next);

  await userEvent.click(screen.getByRole('button', { name: 'Public' }));
  expect(screen.getByRole('button', { name: 'Public' })).toHaveAttribute('aria-pressed', 'true');
  await reply.resolve({ ...room, publicRoom: true });

  await userEvent.click(screen.getByRole('button', { name: /Robot 2/ }));
  expect(screen.getByRole('button', { name: /Robot 2/ })).toHaveAttribute('aria-pressed', 'true');
  await reply.resolve(room);

  await userEvent.click(screen.getAllByRole('button', { name: 'Start 3 · Available' })[0]);
  expect(screen.getAllByRole('button', { name: 'Start 3 · You' })).not.toHaveLength(0);
  await reply.resolve(room);

  // The automatic pick shows the free tile it chose straight away too.
  await userEvent.click(screen.getByRole('button', { name: 'Pick a free tile' }));
  expect(screen.getAllByRole('button', { name: /· You$/ })).not.toHaveLength(0);
  await reply.resolve(room);

  // A new map clears everyone's start tile.
  await userEvent.click(screen.getByRole('button', { name: 'Next map' }));
  expect(screen.queryAllByRole('button', { name: /· You$/ })).toHaveLength(0);
  expect(screen.queryAllByRole('button', { name: /· Guest$/ })).toHaveLength(0);
  await reply.resolve(room);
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
    <MapSelection room={{ ...room, playerId: 'guest' }} error="That tile was just taken." onMap={vi.fn()} onStart={vi.fn()} />,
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
  expect(screen.queryByRole('heading', { name: 'Player limit' })).not.toBeInTheDocument();
});

it('orders the lobby: player limit, game settings, visibility with the code, robot, players, map, then tile', () => {
  render(<RoomSession initialRoom={{ ...room, maxPlayers: 4 }} onLeft={vi.fn()} />);
  const headings = screen.getAllByRole('heading').map((heading) => heading.textContent);
  expect(headings).toEqual([
    'Player limit',
    'Room visibility',
    'Room code',
    'Your robot',
    'Players',
    'Race map',
    'Choose your start tile',
    'Game settings',
  ]);
  // Visibility sits in the same box as the room code.
  const codeBox = screen.getByRole('heading', { name: 'Room code' }).closest('section')!;
  expect(codeBox).toContainElement(screen.getByRole('heading', { name: 'Room visibility' }));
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
  expect(screen.getByText('Give it a name, or keep the one it came with.')).toBeInTheDocument();

  const input = screen.getByRole('textbox', { name: 'Robot name' });
  await userEvent.type(input, '  Rusty  ');
  expect(screen.getByText('5/20')).not.toHaveClass('text-red-400');
  await userEvent.type(input, 'x'.repeat(14));
  expect(screen.getByText('21/20')).toHaveClass('text-red-400');
});

it('asks the server for a random name without saving it', async () => {
  vi.mocked(suggestRobotName).mockResolvedValueOnce('Turbo Toaster').mockRejectedValueOnce(new Error('offline'));
  render(<RoomSession initialRoom={room} onLeft={vi.fn()} />);
  const input = screen.getByRole('textbox', { name: 'Robot name' });

  await userEvent.click(screen.getByRole('button', { name: 'Random name' }));
  expect(input).toHaveValue('Turbo Toaster');
  expect(suggestRobotName).toHaveBeenCalledWith(room);
  expect(setRobotName).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole('button', { name: 'Random name' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not suggest a name. Please try again.');
  expect(input).toHaveValue('Turbo Toaster');
});

it('keeps what the player typed when a random name arrives after they started typing', async () => {
  let answer!: (name: string) => void;
  vi.mocked(suggestRobotName).mockReturnValueOnce(
    new Promise((resolve) => {
      answer = resolve;
    }),
  );
  render(<RoomSession initialRoom={room} onLeft={vi.fn()} />);
  const input = screen.getByRole('textbox', { name: 'Robot name' });

  await userEvent.click(screen.getByRole('button', { name: 'Random name' }));
  await userEvent.clear(input);
  await userEvent.type(input, 'Rusty');
  await act(async () => answer('Turbo Toaster'));

  expect(input).toHaveValue('Rusty');
});

it('shows naming in the robot card only once a robot is picked', () => {
  const guestView = { ...room, playerId: 'guest', players: [room.players[0], { ...room.players[1], robotName: 'Hulk x90' }] };
  render(<RoomSession initialRoom={guestView} onLeft={vi.fn()} />);
  expect(screen.getByText('Pick a robot, then give it a name.')).toBeInTheDocument();
  expect(screen.queryByTestId('robot-nameplate')).not.toBeInTheDocument();
  expect(screen.queryByRole('textbox', { name: 'Robot name' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Random name' })).not.toBeInTheDocument();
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

it('treats names other robots have saved or been offered as taken, including live updates', async () => {
  const { client, deliver } = fakeStomp();
  const named: JoinedRoom = {
    ...room,
    players: [
      { ...room.players[0], robotName: 'Hammer Bot' },
      { ...room.players[1], robotName: 'Hulk x90' },
    ],
    reservedRobotNames: [
      { playerId: 'host', robotName: 'Captain Cog' },
      { playerId: 'guest', robotName: 'Bumper Bot' },
      { playerId: 'guest', robotName: null },
    ],
  };
  render(
    <WebSocketContext.Provider value={client as unknown as Client}>
      <RoomSession initialRoom={named} onLeft={vi.fn()} />
    </WebSocketContext.Provider>,
  );
  expect(client.subscribe).toHaveBeenCalledWith('/topic/game/g/robot-names', expect.any(Function));
  const input = screen.getByRole('textbox', { name: 'Robot name' });
  const save = screen.getByRole('button', { name: 'Save' });

  // Your own suggestion is yours to save.
  await userEvent.clear(input);
  await userEvent.type(input, 'captain cog');
  expect(input).toHaveAttribute('aria-invalid', 'false');
  expect(save).toBeEnabled();

  for (const name of [' bumper BOT ', 'hulk X90']) {
    await userEvent.clear(input);
    await userEvent.type(input, name);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription(
      expect.stringContaining(`Another robot in this room is already called ${name.trim()}.`),
    );
    expect(save).toBeDisabled();
  }

  // Another player is offered a name while you type it.
  await userEvent.clear(input);
  await userEvent.type(input, 'Sir Sparks');
  expect(save).toBeEnabled();
  deliver([{ playerId: 'guest', robotName: 'Sir Sparks' }]);
  expect(save).toBeDisabled();
});

it('powers up the picked robot in a spotlight next to its name', () => {
  render(
    <RoomSession
      initialRoom={{ ...room, players: [{ ...room.players[0], robotName: 'Hammer Bot' }, room.players[1]] }}
      onLeft={vi.fn()}
    />,
  );
  const spotlight = screen.getByTestId('robot-spotlight');
  expect(spotlight.querySelector('img')).toHaveClass('robot-power-up');
  expect(screen.getByTestId('robot-nameplate')).toContainElement(spotlight);
});

it('slides players in and flashes a row green only when that player becomes ready', () => {
  const ready = room.players[0];
  const waiting = room.players[1];
  const lobby = (players: JoinedRoom['players']) => <PlayerSection room={{ ...room, players }} />;
  const { rerender } = render(lobby([ready, waiting]));
  expect(playerRow('Host')).toHaveClass('lobby-row-enter');
  // The host was already ready when the lobby opened, so nothing flashes.
  expect(screen.queryByTestId('ready-flash')).not.toBeInTheDocument();

  rerender(lobby([ready, { ...waiting, avatarId: 2 }]));
  expect(playerRow('Guest')).toContainElement(screen.getByTestId('ready-flash'));

  // A player who drops their tile and picks one again flashes too.
  rerender(
    lobby([
      { ...ready, startPosition: null },
      { ...waiting, avatarId: 2 },
    ]),
  );
  expect(screen.getAllByTestId('ready-flash')).toHaveLength(1);
  rerender(lobby([ready, { ...waiting, avatarId: 2 }]));
  expect(playerRow('Host')).toContainElement(screen.getAllByTestId('ready-flash')[0]);
  expect(screen.getAllByTestId('ready-flash')).toHaveLength(2);
});

it('lights up a start tile on the map while it is pointed at in the list, and shows the map name with a summary', async () => {
  render(<RoomSession initialRoom={room} onLeft={vi.fn()} />);
  expect(screen.getByText(/^\d+ game boards? · \d+ checkpoints? · 6 start tiles$/)).toBeInTheDocument();
  const [marker, listButton] = screen.getAllByRole('button', { name: 'Start 3 · Available' });

  await userEvent.hover(listButton);
  expect(marker).toHaveClass('start-tile-lit');
  await userEvent.unhover(listButton);
  expect(marker).not.toHaveClass('start-tile-lit');

  // Pointing at the marker lights up the list too, and keyboard focus works like hovering.
  await userEvent.hover(marker);
  expect(listButton).toHaveClass('bg-white/[0.1]');
  await userEvent.unhover(marker);
  expect(listButton).not.toHaveClass('bg-white/[0.1]');
  act(() => listButton.focus());
  expect(marker).toHaveClass('start-tile-lit');
  act(() => listButton.blur());
  expect(marker).not.toHaveClass('start-tile-lit');
});
