import type { AvatarId, Direction, TileData } from '../types/Board';
import type { MapLayoutData } from '../types/MapLayout';
import { boardDimensions, mapBounds, rotateTiles } from './boardGeometry';
import type { LaserBeamDto } from '../types/GameStateDto';

/** A tile placed on the whole map, in map coordinates. */
export interface BoardTile3D extends TileData {
  onStartBoard?: boolean;
}

/** Every cell of a map, ready to be built in 3D. */
export interface Board3DData {
  width: number;
  height: number;
  tiles: BoardTile3D[];
}

/** One world unit is one tile; the floor plate is a little smaller to leave a seam between tiles. */
export const TILE_FLOOR = 0.94;

const QUARTER_TURNS: Record<Direction, number> = { NORTH: 0, EAST: 1, SOUTH: 2, WEST: 3 };

/** Body and trim colours, matched to each avatar's artwork. */
export const ROBOT_COLORS: Record<AvatarId, { body: string; trim: string }> = {
  1: { body: '#e74c3c', trim: '#7f8c8d' },
  2: { body: '#8e44ad', trim: '#bdc3c7' },
  3: { body: '#d35400', trim: '#ecf0f1' },
  4: { body: '#27ae60', trim: '#7f8c8d' },
  5: { body: '#f1c40f', trim: '#7a6608' },
  6: { body: '#3498db', trim: '#f1c40f' },
};

/** Fills in blank cells so every square of the map gets a floor. */
function fill(width: number, height: number, tiles: BoardTile3D[]): BoardTile3D[] {
  const supplied = new Map(tiles.map((tile) => [`${tile.x},${tile.y}`, tile]));
  const cells: BoardTile3D[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) cells.push(supplied.get(`${x},${y}`) ?? { x, y });
  }
  return cells;
}

/** Joins the placed boards of a catalog layout into one grid. Call after validation. */
export function layoutBoard(layout: MapLayoutData): Board3DData {
  const bounds = mapBounds(layout.boards);
  const tiles = layout.boards.flatMap((board) => {
    const { width, height } = boardDimensions(board.kind, board.rotation);
    return fill(width, height, rotateTiles(board.tiles, board.kind, board.rotation)).map(({ robot: _robot, ...tile }) => ({
      ...tile,
      x: board.x - bounds.x + tile.x,
      y: board.y - bounds.y + tile.y,
      onStartBoard: board.kind === 'start' || undefined,
    }));
  });
  return { width: bounds.width, height: bounds.height, tiles };
}

/** A plain grid from the server's tile list. */
export function gridBoard(width: number, height: number, tiles: BoardTile3D[]): Board3DData {
  return {
    width,
    height,
    tiles: fill(
      width,
      height,
      tiles.map(({ robot: _robot, ...tile }) => tile),
    ),
  };
}

/** The world position of a tile's centre on the floor, with the map centred on the origin. */
export function tileCenter(x: number, y: number, board: Pick<Board3DData, 'width' | 'height'>): [number, number] {
  return [x - board.width / 2 + 0.5, y - board.height / 2 + 0.5];
}

/** How far, in tiles from the laser's own centre, the beam reaches along its direction. */
export function beamReach(beam: LaserBeamDto) {
  const length = Math.abs(beam.endX - beam.x) + Math.abs(beam.endY - beam.y);
  // A beam that hit a robot ends at the middle of its tile; one stopped by a wall, the antenna or the edge, at the tile's edge.
  return length + (beam.hitPlayerId ? 0 : 0.5);
}

/** Turn about the vertical axis for a model that faces north (-z) when unturned. */
export function directionYaw(direction: Direction): number {
  return (-QUARTER_TURNS[direction] * Math.PI) / 2;
}

/** The angle closest to `current` that points the same way as `target`, so turns go the short way round. */
export function nearestAngle(current: number, target: number): number {
  const full = Math.PI * 2;
  const delta = ((((target - current) % full) + full * 1.5) % full) - Math.PI;
  return current + delta;
}

/** Moves `current` toward `target` at a rate that is the same whatever the frame rate. */
export function approach(current: number, target: number, rate: number, delta: number): number {
  return target + (current - target) * Math.exp(-rate * delta);
}

/** Room left around the fitted board for its frame and the overlays at the viewport's edges. */
const FIT_MARGIN = { x: 90, y: 70 };
/** The steel plate reaches this far past the outer tiles on every side. */
export const PLATE_RIM = 0.6;

/**
 * How far the camera must stand from the board's centre to see all of it.
 * `fov` is the vertical field of view in degrees; `tilt` is the camera's angle from straight down.
 */
export function fitDistance(
  board: Pick<Board3DData, 'width' | 'height'>,
  viewport: { width: number; height: number },
  fov: number,
  tilt: number,
): number {
  const halfView = Math.tan((fov * Math.PI) / 360);
  const usableWidth = Math.max(viewport.width - FIT_MARGIN.x, 1);
  const usableHeight = Math.max(viewport.height - FIT_MARGIN.y, 1);
  const width = board.width + PLATE_RIM * 2;
  const depth = board.height + PLATE_RIM * 2;
  // A tilted board looks shorter from front to back; the near edge comes out a little larger.
  const across = width / 2 / (halfView * (usableWidth / viewport.height)) + (depth / 2) * Math.sin(tilt);
  const along = ((depth / 2) * Math.cos(tilt)) / (halfView * (usableHeight / viewport.height)) + (depth / 2) * Math.sin(tilt);
  return Math.max(across, along);
}
