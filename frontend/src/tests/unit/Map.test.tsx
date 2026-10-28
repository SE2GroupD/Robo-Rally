import { render, screen, within } from '@testing-library/react';
import { Map, type MapRobot } from '../../features/game/components/map/Map';
import { Tile } from '../../features/game/components/map/boards/Tile';
import { defaultMapLayout } from '../fixtures/mapLayouts';

const robots: MapRobot[] = [
  { playerId: 'me', x: 0, y: 0, direction: 'EAST', avatarId: 2, hue: 0 },
  { playerId: 'rival', x: 3, y: 2, direction: 'NORTH', avatarId: 5, hue: 60 },
];

describe('Map', () => {
  it('draws a plain tile grid with robots, including robots on tiles not in the list', () => {
    render(
      <Map
        width={4}
        height={3}
        tiles={[{ x: 0, y: 0, checkpointNumber: 1, robot: { avatarId: 1, hue: 0, direction: 'SOUTH' } }]}
        robots={robots}
        currentPlayerId="me"
      />,
    );

    const map = screen.getByRole('region', { name: 'Game map' });
    // The stale robot that came with the tile data is replaced by the live one.
    expect(within(map).queryByAltText('Robot Player 1')).not.toBeInTheDocument();
    expect(within(map).getByAltText('Robot Player 2')).toBeInTheDocument();
    expect(within(map).getByAltText('Robot Player 5')).toBeInTheDocument();
    expect(within(map).getAllByLabelText('Your robot')).toHaveLength(1);
    expect(screen.getByRole('button', { name: /zoom in/i })).toBeInTheDocument();
  });

  it('draws a catalog layout when one is given', () => {
    render(<Map layout={defaultMapLayout} width={12} height={10} tiles={[]} robots={robots} currentPlayerId="rival" />);

    const map = screen.getByRole('region', { name: 'Game map' });
    expect(within(map).getAllByAltText('Spawn point').length).toBeGreaterThan(0);
    expect(within(map).getByAltText('Robot Player 5')).toBeInTheDocument();
  });

  it('never selects the tiles while the board is dragged', () => {
    render(<Map width={2} height={2} tiles={[]} robots={[]} />);
    expect(screen.getByRole('region', { name: 'Game map' })).toHaveClass('select-none');
  });
});

describe('Tile', () => {
  it('shows a pit instead of the steel floor', () => {
    const { container } = render(<Tile tile={{ x: 0, y: 0, hasPit: true }} />);
    expect(screen.queryByAltText('Steel Tile')).not.toBeInTheDocument();
    expect(container.querySelector('.bg-neutral-950')).toBeInTheDocument();
  });

  it('shows the antenna', () => {
    render(<Tile tile={{ x: 0, y: 0, hasAntenna: true }} />);
    expect(screen.getByText('📡')).toBeInTheDocument();
  });

  it.each([
    ['CLOCKWISE', 'Gear turning right (clockwise)', 'gearRight.png'],
    ['COUNTERCLOCKWISE', 'Gear turning left (counterclockwise)', 'gearLeft.png'],
  ] as const)('shows a %s gear', (rotation, label, image) => {
    render(<Tile tile={{ x: 0, y: 0, gear: rotation }} />);
    expect(screen.getByRole('img', { name: label })).toHaveAttribute('src', expect.stringContaining(image));
  });

  it.each([
    ['SOUTH', 0],
    ['WEST', 90],
    ['NORTH', 180],
    ['EAST', 270],
  ] as const)('turns a robot facing %s by %i degrees', (direction, degrees) => {
    render(<Tile tile={{ x: 0, y: 0, robot: { avatarId: 3, hue: 0, direction } }} />);
    expect(screen.getByAltText('Robot Player 3')).toHaveStyle({ transform: `rotate(${degrees}deg)` });
  });

  it('uses the first robot artwork when the avatar is unknown, and hides the checkpoint under a robot', () => {
    render(<Tile tile={{ x: 0, y: 0, checkpointNumber: 2, robot: { hue: 0, direction: 'EAST' } }} />);
    expect(screen.getByAltText('Robot Player 1')).toBeInTheDocument();
    expect(screen.queryByAltText('Checkpoint 2')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Your robot')).not.toBeInTheDocument();
  });
});
