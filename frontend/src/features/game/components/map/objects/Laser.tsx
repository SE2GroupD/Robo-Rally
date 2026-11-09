import type { Direction, TileData } from '../../../types/Board';

// Drawn as if it fires north, then turned the way it really fires (clockwise degrees).
const ROTATION: Record<Direction, number> = { NORTH: 0, EAST: 90, SOUTH: 180, WEST: 270 };

// One barrel per beam, spread across the housing.
const BARREL_X: Record<number, number[]> = { 1: [25], 2: [19, 31], 3: [15, 25, 35] };

type LaserProps = NonNullable<TileData['laser']>;

/** A board laser on its tile: a housing bolted to the back edge, one barrel per beam, firing along `direction`. */
export function Laser({ direction, beams }: LaserProps) {
  const barrels = BARREL_X[Math.min(Math.max(beams, 1), 3)];
  return (
    <figure
      aria-label={`Laser ${direction.toLowerCase()}, ${beams === 1 ? 'single' : beams === 2 ? 'double' : 'triple'} beam`}
      className="pointer-events-none absolute inset-0 z-10 m-0"
      style={{ transform: `rotate(${ROTATION[direction]}deg)` }}
    >
      <svg viewBox="0 0 50 50" className="h-full w-full" aria-hidden="true">
        {/* the line of fire, faint, so players can see where it will reach */}
        {barrels.map((x) => (
          <line
            key={`line-${x}`}
            x1={x}
            y1="34"
            x2={x}
            y2="0"
            stroke="#ff3b30"
            strokeOpacity="0.35"
            strokeWidth="1.4"
            strokeDasharray="3 3"
          />
        ))}
        {/* housing with a hazard stripe along its top edge */}
        <rect x="9" y="38" width="32" height="10" rx="2" fill="#3c434b" stroke="#1d2126" strokeWidth="1" />
        <rect x="9" y="38" width="32" height="2.5" fill="#f6c945" />
        {barrels.map((x) => (
          <g key={x}>
            <rect x={x - 2.6} y="31.5" width="5.2" height="8" rx="1" fill="#1f242a" />
            <circle cx={x} cy="31.5" r="2.4" fill="#ff3b30" />
            <circle cx={x} cy="31.5" r="1" fill="#ffd9d6" />
          </g>
        ))}
      </svg>
    </figure>
  );
}
