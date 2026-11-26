import type { LaserBeamDto } from '../../types/GameStateDto';
import { TILE_PITCH } from '../../data/boardGeometry';

// Clockwise degrees from pointing east (the way a bar laid along the x axis points).
const ROTATION = { NORTH: 270, EAST: 0, SOUTH: 90, WEST: 180 } as const;

interface LaserBeamsProps {
  beams: LaserBeamDto[];
  /** Changes with every register, so a laser that fires again fires visibly again. */
  beamKey?: string;
  /** The map coordinates of the tile drawn at the top left. */
  origin: { x: number; y: number };
  /** The colour of the robot that fired a beam, by player; board lasers and unknown robots are red. */
  colors?: Record<string, string | undefined>;
}

/** The lasers that fire in the phase being replayed, drawn over the flat board while it is replayed. */
export function LaserBeams({ beams, beamKey, origin, colors = {} }: LaserBeamsProps) {
  return beams.map((beam) => {
    // From the middle of the laser's tile to the middle of the last tile it reaches, or to that tile's far edge
    // when a wall, the antenna or the board edge stopped it.
    const distance = Math.abs(beam.endX - beam.x) + Math.abs(beam.endY - beam.y);
    const length = (distance + (beam.hitPlayerId ? 0 : 0.5)) * TILE_PITCH;
    const thickness = 3 + 2 * beam.beams;
    const color = (beam.shooterPlayerId && colors[beam.shooterPlayerId]) || '#ff5a4f';
    return (
      <div
        key={`${beamKey}/${beam.shooterPlayerId ?? 'board'}/${beam.x},${beam.y}`}
        data-testid="laser-beam"
        aria-hidden="true"
        className="pointer-events-none absolute z-20"
        style={{
          left: (beam.x - origin.x + 0.5) * TILE_PITCH,
          top: (beam.y - origin.y + 0.5) * TILE_PITCH - thickness / 2,
          width: length,
          height: thickness,
          transformOrigin: '0 50%',
          transform: `rotate(${ROTATION[beam.direction]}deg)`,
        }}
      >
        <div
          className="laser-beam h-full w-full rounded-full"
          style={{ backgroundColor: color, boxShadow: `0 0 10px 3px ${color}` }}
        />
      </div>
    );
  });
}
