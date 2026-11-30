import type { LaserBeamDto } from '../../types/GameStateDto';
import { TILE_PITCH } from '../../data/boardGeometry.ts';
import { beamLength, beamOffsets, LASER_ROTATION, perpendicularOffset } from './laserBeamGeometry.ts';

interface LaserBeamsProps {
  beams: LaserBeamDto[];
  /** Changes with every register, so a laser that fires again fires visibly again. */
  beamKey?: string;
  /** The map coordinates of the tile drawn at the top left. */
  origin: { x: number; y: number };
  colors?: Record<string, string | undefined>;
}

/** The lasers that fire in the phase being replayed, drawn over the flat board while it is replayed. */
export function LaserBeams({ beams, beamKey, origin, colors }: LaserBeamsProps) {
  return beams.flatMap((beam) =>
    beamOffsets(beam.beams).map((barrelOffset, barrelIndex) => {
      const color = (beam.shooterPlayerId && colors?.[beam.shooterPlayerId]) || '#ff5a4f';
      const offset = perpendicularOffset(beam.direction, barrelOffset);

      return (
        <div
          key={`${beamKey}/${beam.shooterPlayerId ?? 'board'}/${beam.x},${beam.y}/${barrelIndex}`}
          data-testid="laser-beam"
          aria-hidden="true"
          className="pointer-events-none absolute z-20"
          style={{
            left: (beam.x - origin.x + 0.5) * TILE_PITCH + offset.x,
            top: (beam.y - origin.y + 0.5) * TILE_PITCH + offset.y - 2.5,
            width: beamLength(beam, !beam.hitPlayerId),
            height: 5,
            transformOrigin: '0 50%',
            transform: `rotate(${LASER_ROTATION[beam.direction]}deg)`,
          }}
        >
          <div
            className="laser-beam h-full w-full rounded-full"
            style={{ backgroundColor: color, boxShadow: `0 0 10px 3px ${color}` }}
          />
        </div>
      );
    }),
  );
}
