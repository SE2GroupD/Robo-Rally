import { TILE_PITCH } from '../../data/boardGeometry.ts';
import type { LaserBeamDto } from '../../types/GameStateDto';

const ROTATION = { NORTH: 270, EAST: 0, SOUTH: 90, WEST: 180 } as const;

/** The subdued laser lines printed permanently onto the factory floor. */
export function StaticLaserBeams({ beams }: { beams: LaserBeamDto[] }) {
  return beams.map((beam) => {
    const distance = Math.abs(beam.endX - beam.x) + Math.abs(beam.endY - beam.y);
    const length = (distance + 0.5) * TILE_PITCH;

    return (
      <div
        key={`${beam.x},${beam.y}`}
        data-testid="static-laser-beam"
        aria-hidden="true"
        className="pointer-events-none absolute z-[9] h-0.5 origin-left bg-red-600/75 shadow-[0_0_3px_rgba(239,68,68,0.65)]"
        style={{
          left: (beam.x + 0.5) * TILE_PITCH,
          top: (beam.y + 0.5) * TILE_PITCH - 1,
          width: length,
          transform: `rotate(${ROTATION[beam.direction]}deg)`,
        }}
      />
    );
  });
}
