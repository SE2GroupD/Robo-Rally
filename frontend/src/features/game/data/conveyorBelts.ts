import type { Direction, TileData } from '../types/Board';

/** Which neighbouring belts feed a belt tile, seen from the way the tile itself points. */
export interface BeltInputs {
  back: boolean;
  left: boolean;
  right: boolean;
}

/** How a belt tile is drawn: a plain straight piece, a corner, or a piece where other belts join in. */
export type BeltShape = 'straight' | 'turn' | 'join';

/** The word for a belt that is not straight, as heard by screen readers and seen in the 3D scene's names. */
export const BELT_SHAPE_NAME = { turn: 'turning', join: 'joining' } as const;

const STEP: Record<Direction, { x: number; y: number }> = {
  NORTH: { x: 0, y: -1 },
  EAST: { x: 1, y: 0 },
  SOUTH: { x: 0, y: 1 },
  WEST: { x: -1, y: 0 },
};

const OPPOSITE: Record<Direction, Direction> = { NORTH: 'SOUTH', EAST: 'WEST', SOUTH: 'NORTH', WEST: 'EAST' };
const CLOCKWISE: Record<Direction, Direction> = { NORTH: 'EAST', EAST: 'SOUTH', SOUTH: 'WEST', WEST: 'NORTH' };
const COUNTERCLOCKWISE: Record<Direction, Direction> = { NORTH: 'WEST', WEST: 'SOUTH', SOUTH: 'EAST', EAST: 'NORTH' };

export const beltKey = (x: number, y: number) => `${x},${y}`;

/**
 * For every belt tile, which of its neighbours push onto it. A neighbour feeds a tile when it is a belt of
 * either speed that points at the tile, so a regular belt can turn into an express one and the other way round.
 * The tiles must share one coordinate system, so belts on neighbouring boards can feed each other.
 */
export function beltInputsByTile(tiles: readonly TileData[]): Map<string, BeltInputs> {
  const belts = new Map<string, Direction>();
  for (const tile of tiles) {
    if (tile.conveyor) belts.set(beltKey(tile.x, tile.y), tile.conveyor.direction);
  }
  const inputs = new Map<string, BeltInputs>();
  for (const tile of tiles) {
    if (!tile.conveyor) continue;
    const { direction } = tile.conveyor;
    const fedFrom = (side: Direction) => belts.get(beltKey(tile.x + STEP[side].x, tile.y + STEP[side].y)) === OPPOSITE[side];
    inputs.set(beltKey(tile.x, tile.y), {
      back: fedFrom(OPPOSITE[direction]),
      left: fedFrom(COUNTERCLOCKWISE[direction]),
      right: fedFrom(CLOCKWISE[direction]),
    });
  }
  return inputs;
}

/**
 * A belt that is fed only from one side bends round the corner. A belt that is fed from two or more sides, from
 * behind and the side or from both sides, is where belts join. Every other belt runs straight.
 */
export function beltShape(inputs?: BeltInputs): BeltShape {
  if (!inputs) return 'straight';
  const feeders = Number(inputs.back) + Number(inputs.left) + Number(inputs.right);
  if (feeders >= 2) return 'join';
  return !inputs.back && feeders === 1 ? 'turn' : 'straight';
}
