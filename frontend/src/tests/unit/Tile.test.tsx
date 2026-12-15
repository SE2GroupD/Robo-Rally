import { render, screen } from '@testing-library/react';
import { Tile } from '../../features/game/components/map/boards/Tile';

it('shows a push panel with its direction and active registers', () => {
  render(<Tile tile={{ x: 0, y: 0, pushPanel: { direction: 'SOUTH', activeRegisters: [1, 3, 5] } }} />);
  const panel = screen.getByRole('figure', { name: 'Push panel south, registers 1, 3, 5' });
  expect(panel).toHaveTextContent('↓');
  expect(panel).toHaveTextContent('1 · 3 · 5');
});

it.each([
  ['SOUTH', 0],
  ['WEST', 90],
  ['NORTH', 180],
  ['EAST', 270],
] as const)('rotates the push-panel artwork %s while keeping its numbers upright', (direction, rotation) => {
  render(<Tile tile={{ x: 0, y: 0, pushPanel: { direction, activeRegisters: [2, 4] } }} />);

  const panel = screen.getByRole('figure', { name: `Push panel ${direction.toLowerCase()}, registers 2, 4` });
  const image = panel.querySelector('img');

  expect(image).toHaveAttribute('src', expect.stringContaining('pushPanel.png'));
  expect(image).toHaveStyle({ transform: `rotate(${rotation}deg)` });
  expect(panel.querySelector('figcaption')).toHaveTextContent('2 · 4');
  expect(panel.querySelector('figcaption')?.style.transform).toBe('');
});

it('shows an express conveyor in its direction', () => {
  render(<Tile tile={{ x: 0, y: 0, conveyor: { direction: 'EAST', isExpress: true } }} />);
  const belt = screen.getByRole('img', { name: 'Express conveyor east' });
  expect(belt).toHaveAttribute('src', expect.stringContaining('conveyor2.png'));
  expect(belt).toHaveStyle({ transform: 'rotate(0deg)' });
});

it('draws a belt that is fed from one side as a corner piece, turned to its direction', () => {
  render(<Tile tile={{ x: 0, y: 0, conveyor: { direction: 'EAST' } }} belt={{ back: false, left: true, right: false }} />);
  const belt = screen.getByRole('img', { name: 'Regular turning conveyor east' });
  expect(belt).toHaveAttribute('src', expect.stringContaining('data:image/svg+xml'));
  expect(belt).toHaveStyle({ transform: 'rotate(90deg)' });
  expect(belt).toHaveAttribute('data-express', 'false');
  expect(screen.queryByRole('img', { name: 'Regular conveyor east' })).not.toBeInTheDocument();
});

it('marks a corner piece as express when its belt is', () => {
  render(
    <Tile
      tile={{ x: 0, y: 0, conveyor: { direction: 'NORTH', isExpress: true } }}
      belt={{ back: false, left: false, right: true }}
    />,
  );
  const belt = screen.getByRole('img', { name: 'Express turning conveyor north' });
  expect(belt).toHaveAttribute('data-express', 'true');
  expect(belt).toHaveStyle({ transform: 'rotate(0deg)' });
});

it.each([
  ['from behind and the left', { back: true, left: true, right: false }],
  ['from behind and the right', { back: true, left: false, right: true }],
  ['from both sides', { back: false, left: true, right: true }],
  ['from behind and both sides', { back: true, left: true, right: true }],
] as const)('draws a belt that other belts join %s as a joining piece', (_sides, belt) => {
  render(<Tile tile={{ x: 0, y: 0, conveyor: { direction: 'SOUTH', isExpress: true } }} belt={belt} />);
  const piece = screen.getByRole('img', { name: 'Express joining conveyor south' });
  expect(piece).toHaveAttribute('src', expect.stringContaining('data:image/svg+xml'));
  expect(piece).toHaveAttribute('data-express', 'true');
  expect(piece).toHaveStyle({ transform: 'rotate(180deg)' });
});

it('keeps the straight artwork for a belt that runs on from the belt behind it', () => {
  render(<Tile tile={{ x: 0, y: 0, conveyor: { direction: 'EAST' } }} belt={{ back: true, left: false, right: false }} />);
  expect(screen.getByRole('img', { name: 'Regular conveyor east' })).toHaveAttribute(
    'src',
    expect.stringContaining('conveyor1.png'),
  );
});

it.each([
  [{ north: true, east: true }, 0],
  [{ east: true, south: true }, 90],
  [{ south: true, west: true }, 180],
  [{ west: true, north: true }, 270],
] as const)('renders adjacent walls %j with the corner artwork rotated %i degrees', (walls, rotation) => {
  render(<Tile tile={{ x: 0, y: 0, walls, checkpointNumber: 1 }} />);

  const corner = screen.getByRole('img', { name: /^Walls / });
  expect(corner).toHaveAttribute('src', expect.stringContaining('two_wall.png'));
  expect(corner).toHaveStyle({ transform: `rotate(${rotation}deg)` });
  expect(corner.style.clipPath).toContain('polygon');
  expect(screen.queryByRole('img', { name: /^Wall / })).not.toBeInTheDocument();
});

it.each([
  { north: true },
  { north: true, south: true },
  { east: true, west: true },
  { north: true, east: true, south: true },
  { north: true, east: true, south: true, west: true },
])('keeps individual wall strips for %j', (walls) => {
  render(<Tile tile={{ x: 0, y: 0, walls }} />);

  expect(screen.queryByRole('img', { name: /^Walls / })).not.toBeInTheDocument();
  expect(screen.getAllByRole('img', { name: /^Wall / })).toHaveLength(Object.keys(walls).length);
});

it('marks the current player robot on the board', () => {
  render(
    <Tile
      tile={{
        x: 0,
        y: 0,
        robot: { avatarId: 1, hue: 0, direction: 'EAST', isCurrentPlayer: true },
      }}
    />,
  );

  expect(screen.getByLabelText('Your robot')).toHaveTextContent('YOU');
});
