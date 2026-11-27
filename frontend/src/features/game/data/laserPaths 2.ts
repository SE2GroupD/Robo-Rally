import type { Direction, TileData, WallConfig } from '../types/Board';
import type { LaserBeamDto } from '../types/GameStateDto';

interface LaserBoard {
  width: number;
  height: number;
  tiles: TileData[];
}

const STEP: Record<Direction, { x: number; y: number }> = {
  NORTH: { x: 0, y: -1 },
  EAST: { x: 1, y: 0 },
  SOUTH: { x: 0, y: 1 },
  WEST: { x: -1, y: 0 },
};

const WALL: Record<Direction, keyof WallConfig> = {
  NORTH: 'north',
  EAST: 'east',
  SOUTH: 'south',
  WEST: 'west',
};

const OPPOSITE: Record<Direction, Direction> = {
  NORTH: 'SOUTH',
  EAST: 'WEST',
  SOUTH: 'NORTH',
  WEST: 'EAST',
};

/**
 * Derives the permanent line painted between every board-laser emitter and its stopping wall,
 * antenna, or map edge. This deliberately mirrors the backend's board-laser tracing rules.
 */
export function staticLaserPaths(board: LaserBoard): LaserBeamDto[] {
  const tiles = new Map(board.tiles.map((tile) => [`${tile.x},${tile.y}`, tile]));
  const tileAt = (x: number, y: number) => tiles.get(`${x},${y}`);
  const onBoard = (x: number, y: number) => x >= 0 && x < board.width && y >= 0 && y < board.height;

  return board.tiles
    .filter((tile): tile is TileData & { laser: NonNullable<TileData['laser']> } => tile.laser !== undefined)
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((source) => {
      const { direction, beams } = source.laser;
      const step = STEP[direction];
      let x = source.x;
      let y = source.y;

      while (true) {
        const current = tileAt(x, y);
        const nextX = x + step.x;
        const nextY = y + step.y;
        const next = tileAt(nextX, nextY);
        const blocked =
          current?.walls?.[WALL[direction]] === true ||
          (onBoard(nextX, nextY) && next?.walls?.[WALL[OPPOSITE[direction]]] === true) ||
          next?.hasAntenna === true;

        if (blocked || !onBoard(nextX, nextY)) {
          return { x: source.x, y: source.y, direction, endX: x, endY: y, beams, hitPlayerId: null };
        }

        x = nextX;
        y = nextY;
      }
    });
}
