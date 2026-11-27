import { TILE_PITCH } from '../../data/boardGeometry.ts';
import type { Direction } from '../../types/Board.ts';
import type { LaserBeamDto } from '../../types/GameStateDto.ts';

export const LASER_ROTATION: Record<Direction, number> = { NORTH: 270, EAST: 0, SOUTH: 90, WEST: 180 };

const BARREL_OFFSETS: Record<number, number[]> = {
  1: [0],
  2: [-6, 6],
  3: [-10, 0, 10],
};

export function beamOffsets(beams: number): number[] {
  return BARREL_OFFSETS[Math.min(Math.max(beams, 1), 3)];
}

export function beamLength(beam: LaserBeamDto, extendPastLastTile: boolean): number {
  const distance = Math.abs(beam.endX - beam.x) + Math.abs(beam.endY - beam.y);
  return (distance + (extendPastLastTile ? 0.5 : 0)) * TILE_PITCH;
}

/** Moves a barrel sideways relative to its firing direction. */
export function perpendicularOffset(direction: Direction, offset: number): { x: number; y: number } {
  switch (direction) {
    case 'NORTH':
      return { x: offset, y: 0 };
    case 'EAST':
      return { x: 0, y: offset };
    case 'SOUTH':
      return { x: -offset, y: 0 };
    case 'WEST':
      return { x: 0, y: -offset };
  }
}
