import { TILE_PITCH } from '../../data/boardGeometry.ts';
import type { LaserBeamDto } from '../../types/GameStateDto';
import { beamLength, beamOffsets, LASER_ROTATION, perpendicularOffset } from './laserBeamGeometry.ts';

/** The subdued laser lines printed permanently onto the factory floor. */
export function StaticLaserBeams({ beams }: { beams: LaserBeamDto[] }) {
  return beams.flatMap((beam) =>
    beamOffsets(beam.beams).map((barrelOffset, barrelIndex) => {
      const offset = perpendicularOffset(beam.direction, barrelOffset);

      return (
        <div
          key={`${beam.x},${beam.y}/${barrelIndex}`}
          data-testid="static-laser-beam"
          aria-hidden="true"
          className="pointer-events-none absolute z-[9] h-0.5 origin-left bg-red-600/75 shadow-[0_0_3px_rgba(239,68,68,0.65)]"
          style={{
            left: (beam.x + 0.5) * TILE_PITCH + offset.x,
            top: (beam.y + 0.5) * TILE_PITCH + offset.y - 1,
            width: beamLength(beam, true),
            transform: `rotate(${LASER_ROTATION[beam.direction]}deg)`,
          }}
        />
      );
    }),
  );
}
