import type { TileData } from '../../../types/Board';
import type { BoardRotation } from '../../../types/MapLayout';
import type { BeltInputs } from '../../../data/conveyorBelts';
import { rotateTiles } from '../../../data/boardGeometry';
import { TileGrid } from './TileGrid';

interface GameBoardProps {
  layoutData?: TileData[];
  rotation?: BoardRotation;
  beltInputsAt?: (x: number, y: number) => BeltInputs | undefined;
}

export function GameBoard({ layoutData = [], rotation = 0, beltInputsAt }: GameBoardProps) {
  return <TileGrid layoutData={rotateTiles(layoutData, 'game', rotation)} width={10} height={10} beltInputsAt={beltInputsAt} />;
}
