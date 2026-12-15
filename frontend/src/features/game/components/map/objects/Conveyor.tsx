import type { Direction, TileData } from '../../../types/Board';
import { flatBeltImage } from '../../../data/conveyorArt';
import { beltShape, type BeltInputs } from '../../../data/conveyorBelts';
import conveyorImage from '../../../../../assets/objects/conveyor1.png';
import expressConveyorImage from '../../../../../assets/objects/conveyor2.png';

// Both conveyor images point east before rotation.
const ROTATION: Record<Direction, number> = { NORTH: 270, EAST: 0, SOUTH: 90, WEST: 180 };
// The artwork of a belt that turns points up before rotation.
const SHAPE_ROTATION: Record<Direction, number> = { NORTH: 0, EAST: 90, SOUTH: 180, WEST: 270 };

type ConveyorProps = NonNullable<TileData['conveyor']> & {
  /** Which neighbouring belts feed this one, so a belt that turns can be drawn as a corner. */
  inputs?: BeltInputs;
};

export function Conveyor({ direction, isExpress, inputs }: ConveyorProps) {
  const express = Boolean(isExpress);
  const custom = inputs && beltShape(inputs) !== 'straight';
  return (
    <img
      src={custom ? flatBeltImage(inputs, express) : express ? expressConveyorImage : conveyorImage}
      alt={`${express ? 'Express' : 'Regular'} ${custom ? 'turning ' : ''}conveyor ${direction.toLowerCase()}`}
      draggable={false}
      data-express={express}
      className="game-conveyor absolute inset-0 h-full w-full object-cover"
      style={{ transform: `rotate(${(custom ? SHAPE_ROTATION : ROTATION)[direction]}deg)` }}
    />
  );
}
