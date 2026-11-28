import { render, screen } from '@testing-library/react';
import { Tile } from '../../features/game/components/map/boards/Tile';
import { MapLayout } from '../../features/game/components/map/MapLayout';
import { LaserBeams } from '../../features/game/components/map/LaserBeams';
import { TILE_PITCH } from '../../features/game/data/boardGeometry';
import { defaultMapLayout } from '../fixtures/mapLayouts';
import type { LaserBeamDto } from '../../features/game/types/GameStateDto';
import { StaticLaserBeams } from '../../features/game/components/map/StaticLaserBeams';

const beam: LaserBeamDto = { x: 1, y: 2, direction: 'EAST', endX: 3, endY: 2, beams: 1, hitPlayerId: 'me' };

describe('2D laser and reboot token', () => {
  it.each([
    ['NORTH', 0],
    ['EAST', 90],
    ['SOUTH', 180],
    ['WEST', 270],
  ] as const)('turns a laser firing %s by %i degrees, with a barrel for each beam', (direction, degrees) => {
    render(<Tile tile={{ x: 0, y: 0, laser: { direction, beams: 2 } }} />);

    const laser = screen.getByLabelText(`Laser ${direction.toLowerCase()}, double beam`);
    expect(laser).toHaveStyle({ transform: `rotate(${degrees}deg)` });
    expect(laser.querySelectorAll('circle')).toHaveLength(4); // lens and glint for each of the two barrels
  });

  it('names single and triple lasers', () => {
    const { rerender } = render(<Tile tile={{ x: 0, y: 0, laser: { direction: 'SOUTH', beams: 1 } }} />);
    expect(screen.getByLabelText('Laser south, single beam').querySelectorAll('circle')).toHaveLength(2);

    rerender(<Tile tile={{ x: 0, y: 0, laser: { direction: 'SOUTH', beams: 3 } }} />);
    expect(screen.getByLabelText('Laser south, triple beam').querySelectorAll('circle')).toHaveLength(6);
  });

  it('draws a reboot token with its arrow turned the way it pushes', () => {
    render(<Tile tile={{ x: 0, y: 0, rebootToken: { direction: 'SOUTH' } }} />);

    expect(screen.getByLabelText('Reboot token, arrow south')).toHaveStyle({ transform: 'rotate(180deg)' });
  });

  it('draws neither on an ordinary tile', () => {
    render(<Tile tile={{ x: 0, y: 0 }} />);

    expect(screen.queryByLabelText(/^Laser/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Reboot token/)).not.toBeInTheDocument();
  });
});

describe('2D laser beams', () => {
  const origin = { x: 0, y: 0 };

  it('runs from the middle of the laser to the middle of the robot it hit', () => {
    render(<LaserBeams beams={[beam]} beamKey="r1" origin={origin} />);

    const [outer] = screen.getAllByTestId('laser-beam');
    expect(outer).toHaveStyle({
      left: `${1.5 * TILE_PITCH}px`,
      width: `${2 * TILE_PITCH}px`,
      transform: 'rotate(0deg)',
    });
  });

  it('reaches half a tile further when a wall stopped it, and turns with its direction', () => {
    render(
      <LaserBeams beams={[{ ...beam, direction: 'SOUTH', endX: 1, endY: 4, hitPlayerId: null }]} beamKey="r1" origin={origin} />,
    );

    expect(screen.getByTestId('laser-beam')).toHaveStyle({
      width: `${2.5 * TILE_PITCH}px`,
      transform: 'rotate(90deg)',
    });
  });

  it('is positioned relative to the tile drawn at the top left, and keeps double beams separate', () => {
    render(
      <LaserBeams
        beams={[
          { ...beam, beams: 1 },
          { ...beam, y: 3, endY: 3, beams: 2 },
        ]}
        beamKey="r1"
        origin={{ x: -1, y: 1 }}
      />,
    );

    const [single, doubleTop, doubleBottom] = screen.getAllByTestId('laser-beam');
    expect(single).toHaveStyle({ left: `${2.5 * TILE_PITCH}px`, height: '5px' });
    expect(doubleTop).toHaveStyle({ top: `${2.5 * TILE_PITCH - 8.5}px`, height: '5px' });
    expect(doubleBottom).toHaveStyle({ top: `${2.5 * TILE_PITCH + 3.5}px`, height: '5px' });
  });

  it("draws a robot's beam in that robot's colour and a board laser's beam in red", () => {
    render(
      <LaserBeams
        beams={[
          { ...beam, shooterPlayerId: 'p1' },
          { ...beam, y: 4, endY: 4, shooterPlayerId: null },
        ]}
        beamKey="r1"
        origin={origin}
        colors={{ p1: 'hsl(120, 95%, 58%)' }}
      />,
    );

    const [robotBeam, boardBeam] = screen.getAllByTestId('laser-beam');
    expect(robotBeam.firstElementChild).toHaveStyle({ backgroundColor: 'hsl(120, 95%, 58%)' });
    expect(boardBeam.firstElementChild).toHaveStyle({ backgroundColor: '#ff5a4f' });
  });

  it('keeps a robot beam and a board beam that start on the same tile apart', () => {
    render(
      <LaserBeams
        beams={[
          { ...beam, shooterPlayerId: 'p1' },
          { ...beam, shooterPlayerId: null },
        ]}
        beamKey="r1"
        origin={origin}
      />,
    );

    expect(screen.getAllByTestId('laser-beam')).toHaveLength(2);
  });

  it('shows on the flat map only while lasers are firing', () => {
    const { rerender } = render(<MapLayout layout={defaultMapLayout} />);
    expect(screen.queryByTestId('laser-beam')).not.toBeInTheDocument();

    rerender(<MapLayout layout={defaultMapLayout} laserBeams={[beam]} beamKey="r1" />);
    expect(screen.getAllByTestId('laser-beam')).toHaveLength(1);

    rerender(<MapLayout layout={defaultMapLayout} laserBeams={[]} beamKey="r1" />);
    expect(screen.queryByTestId('laser-beam')).not.toBeInTheDocument();
  });
});

describe('static 2D laser beams', () => {
  it('draws a subdued wall-to-wall line without the firing animation', () => {
    render(<StaticLaserBeams beams={[{ ...beam, endX: 3, hitPlayerId: null }]} />);

    const line = screen.getByTestId('static-laser-beam');
    expect(line).toHaveStyle({ width: `${2.5 * TILE_PITCH}px`, transform: 'rotate(0deg)' });
    expect(line).not.toHaveClass('laser-beam');
  });

  it('draws one parallel line for each barrel', () => {
    render(<StaticLaserBeams beams={[{ ...beam, beams: 2, hitPlayerId: null }]} />);

    const [top, bottom] = screen.getAllByTestId('static-laser-beam');
    expect(top).toHaveStyle({ top: `${2.5 * TILE_PITCH - 7}px` });
    expect(bottom).toHaveStyle({ top: `${2.5 * TILE_PITCH + 5}px` });
  });
});
