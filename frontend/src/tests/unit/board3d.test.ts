import {
  approach,
  directionYaw,
  fitDistance,
  gridBoard,
  layoutBoard,
  nearestAngle,
  tileCenter,
} from '../../features/game/data/board3d';
import { defaultMapLayout, offsetMapLayout } from '../fixtures/mapLayouts';

describe('board3d', () => {
  it('joins the placed boards into one grid with every cell filled', () => {
    const board = layoutBoard(defaultMapLayout);

    expect(board).toMatchObject({ width: 13, height: 10 });
    expect(board.tiles).toHaveLength(130);
    expect(board.tiles).toContainEqual({ x: 1, y: 1, isSpawnPoint: true, onStartBoard: true, walls: undefined });
    // Game board tiles are shifted past the three columns of the start board.
    expect(board.tiles).toContainEqual(expect.objectContaining({ x: 6, y: 2, hasPit: true, onStartBoard: undefined }));
    expect(board.tiles).toContainEqual(expect.objectContaining({ x: 10, y: 2, checkpointNumber: 1 }));
  });

  it('turns rotated boards and measures from the top-left board', () => {
    const board = layoutBoard(offsetMapLayout);

    expect(board).toMatchObject({ width: 25, height: 18 });
    expect(board.tiles).toContainEqual(expect.objectContaining({ conveyor: { direction: 'SOUTH' } }));
    expect(Math.min(...board.tiles.map((tile) => tile.x))).toBe(0);
    expect(Math.min(...board.tiles.map((tile) => tile.y))).toBe(0);
  });

  it('fills a server grid and drops the robots that came with its tiles', () => {
    const board = gridBoard(2, 2, [{ x: 1, y: 0, hasPit: true, robot: { hue: 0, direction: 'EAST' } }]);

    expect(board.tiles).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0, hasPit: true },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ]);
  });

  it('centres the map on the origin', () => {
    expect(tileCenter(0, 0, { width: 4, height: 2 })).toEqual([-1.5, -0.5]);
    expect(tileCenter(3, 1, { width: 4, height: 2 })).toEqual([1.5, 0.5]);
  });

  it('turns a north-facing model to each direction', () => {
    expect(directionYaw('NORTH')).toBeCloseTo(0);
    expect(directionYaw('EAST')).toBeCloseTo(-Math.PI / 2);
    expect(directionYaw('SOUTH')).toBeCloseTo(-Math.PI);
    expect(directionYaw('WEST')).toBeCloseTo((-3 * Math.PI) / 2);
  });

  it('turns the short way round', () => {
    // North to west is a quarter turn left, not three quarters right.
    expect(nearestAngle(0, directionYaw('WEST'))).toBeCloseTo(Math.PI / 2);
    expect(nearestAngle(Math.PI / 2, directionYaw('SOUTH'))).toBeCloseTo(Math.PI);
    expect(nearestAngle(4 * Math.PI, 0)).toBeCloseTo(4 * Math.PI);
  });

  it('closes in on a target at the same pace whatever the frame rate', () => {
    expect(approach(0, 1, 10, 0)).toBe(0);
    expect(approach(0, 1, 10, 0.1)).toBeCloseTo(1 - Math.exp(-1));
    expect(approach(approach(0, 1, 10, 0.05), 1, 10, 0.05)).toBeCloseTo(approach(0, 1, 10, 0.1));
  });

  it('backs the camera off further for bigger boards and smaller views', () => {
    const view = { width: 1200, height: 700 };
    const small = fitDistance({ width: 10, height: 10 }, view, 32, 0.7);

    expect(fitDistance({ width: 20, height: 10 }, view, 32, 0.7)).toBeGreaterThan(small);
    expect(fitDistance({ width: 10, height: 10 }, { width: 600, height: 700 }, 32, 0.7)).toBeGreaterThan(small);
    // A view smaller than its margins still gives a usable distance.
    expect(Number.isFinite(fitDistance({ width: 10, height: 10 }, { width: 0, height: 0 }, 32, 0.7))).toBe(true);
  });
});
