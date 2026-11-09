import type { Direction, TileData } from '../../../types/Board';

// Drawn as if the arrow points north, then turned the way it really points (clockwise degrees).
const ROTATION: Record<Direction, number> = { NORTH: 0, EAST: 90, SOUTH: 180, WEST: 270 };

type RebootTokenProps = NonNullable<TileData['rebootToken']>;

// The power ring: open where the arrow comes out, solid round the back, dashed up the right side.
const RING = [
  'M 25.6 14.6 A 11 11 0 1 0 36 25',
  'M 36.3 21.5 A 11 11 0 0 0 33.4 17',
  'M 31.8 15.8 A 11 11 0 0 0 29.8 14.6',
];

/** A reboot token: a green tile with a droplet, a power ring and an arrow. Robots that fall land on it. */
export function RebootToken({ direction }: RebootTokenProps) {
  return (
    <figure
      aria-label={`Reboot token, arrow ${direction.toLowerCase()}`}
      className="pointer-events-none absolute inset-0 z-10 m-0"
      style={{ transform: `rotate(${ROTATION[direction]}deg)` }}
    >
      <svg viewBox="0 0 50 50" className="h-full w-full" aria-hidden="true">
        <rect x="3" y="3" width="44" height="44" rx="7" fill="#3f8d24" />
        <path d="M25 5 C30 11 40 17 40 28 A15 15 0 0 1 10 28 C10 17 20 11 25 5 Z" fill="#2c6a17" />
        <path d="M25 8.5 C29 14 37 19 37 28 A12 12 0 0 1 13 28 C13 19 21 14 25 8.5 Z" fill="#58b02f" />
        {RING.map((d) => (
          <path key={d} d={d} fill="none" stroke="#f4f8ee" strokeWidth="2.6" strokeLinecap="round" />
        ))}
        <path d="M23.2 30 V22 H20 L25 13 L30 22 H26.8 V30 Z" fill="#fff" />
      </svg>
    </figure>
  );
}
