import type { TileData } from '../../../types/Board';
import type { BoardRotation } from '../../../types/MapLayout';
import type { BeltInputs } from '../../../data/conveyorBelts';
import { boardDimensions, rotateTiles } from '../../../data/boardGeometry';
import { TileGrid } from './TileGrid';

interface StartBoardProps {
  layoutData?: TileData[];
  rotation?: BoardRotation;
  beltInputsAt?: (x: number, y: number) => BeltInputs | undefined;
}

export function StartBoard({ layoutData = [], rotation = 0, beltInputsAt }: StartBoardProps) {
  return (
    <TileGrid
      layoutData={rotateTiles(layoutData, 'start', rotation)}
      {...boardDimensions('start', rotation)}
      beltInputsAt={beltInputsAt}
    />
  );
}
