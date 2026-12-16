import { Tile } from './Tile';
import type { TileData } from '../../../types/Board';
import { beltInputsByTile, beltKey, type BeltInputs } from '../../../data/conveyorBelts';
import { TILE_GAP, TILE_SIZE } from '../../../data/boardGeometry';

interface TileGridProps {
  layoutData?: TileData[];
  width: number;
  height: number;
  /** Which belts feed the belt at a tile of this grid, when the belts of neighbouring boards matter too. */
  beltInputsAt?: (x: number, y: number) => BeltInputs | undefined;
}

export function TileGrid({ layoutData = [], width, height, beltInputsAt }: TileGridProps) {
  const supplied = new Map(layoutData.map((tile) => [`${tile.x},${tile.y}`, tile]));
  const tiles: TileData[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) tiles.push(supplied.get(`${x},${y}`) ?? { x, y });
  }

  const ownBelts = beltInputsAt ? undefined : beltInputsByTile(tiles);
  const beltOf = (tile: TileData) => (beltInputsAt ? beltInputsAt(tile.x, tile.y) : ownBelts?.get(beltKey(tile.x, tile.y)));

  return (
    <div className="grid w-max bg-neutral-800" style={{ gap: TILE_GAP, gridTemplateColumns: `repeat(${width}, ${TILE_SIZE}px)` }}>
      {tiles.map((tile) => (
        <Tile key={`${tile.x},${tile.y}`} tile={tile} belt={beltOf(tile)} />
      ))}
    </div>
  );
}
