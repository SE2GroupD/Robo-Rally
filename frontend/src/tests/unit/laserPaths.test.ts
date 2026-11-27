import { describe, expect, it } from 'vitest';
import { staticLaserPaths } from '../../features/game/data/laserPaths';

describe('static laser paths', () => {
  it('extends through open tiles to the far wall', () => {
    const [beam] = staticLaserPaths({
      width: 4,
      height: 1,
      tiles: [
        { x: 0, y: 0, walls: { west: true }, laser: { direction: 'EAST', beams: 1 } },
        { x: 2, y: 0, walls: { east: true } },
      ],
    });

    expect(beam).toEqual({ x: 0, y: 0, direction: 'EAST', endX: 2, endY: 0, beams: 1, hitPlayerId: null });
  });

  it('stops before a neighbouring wall or antenna and otherwise reaches the map edge', () => {
    const wall = staticLaserPaths({
      width: 4,
      height: 1,
      tiles: [
        { x: 0, y: 0, laser: { direction: 'EAST', beams: 1 } },
        { x: 2, y: 0, walls: { west: true } },
      ],
    })[0];
    const antenna = staticLaserPaths({
      width: 4,
      height: 1,
      tiles: [
        { x: 0, y: 0, laser: { direction: 'EAST', beams: 1 } },
        { x: 2, y: 0, hasAntenna: true },
      ],
    })[0];
    const edge = staticLaserPaths({
      width: 4,
      height: 1,
      tiles: [{ x: 1, y: 0, laser: { direction: 'EAST', beams: 2 } }],
    })[0];

    expect(wall.endX).toBe(1);
    expect(antenna.endX).toBe(1);
    expect(edge).toMatchObject({ endX: 3, endY: 0, beams: 2 });
  });
});
