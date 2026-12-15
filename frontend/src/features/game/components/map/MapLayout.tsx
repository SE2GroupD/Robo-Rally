import { Robot } from './objects/Robot';
import type { MapRobot } from './Map.tsx';
import type { MapLayoutData } from '../../types/MapLayout';
import { mapBounds, TILE_GAP, TILE_PITCH, TILE_SIZE, validateMapLayout } from '../../data/boardGeometry.ts';
import { GameBoard } from './boards/GameBoard';
import { StartBoard } from './boards/StartBoard';
import steelTexture from '../../../../assets/steel.png';
import { useMemo, useState } from 'react';
import type { AvatarId, Direction } from '../../types/Board';
import { describeRobotPlay } from '../../data/cardLabels.ts';
import { LaserBeams } from './LaserBeams.tsx';
import type { LaserBeamDto } from '../../types/GameStateDto';
import { layoutBoard } from '../../data/board3d.ts';
import { beamColor } from '../../data/laserBeams';
import { staticLaserPaths } from '../../data/laserPaths.ts';
import { beltInputsByTile, beltKey } from '../../data/conveyorBelts';
import { StaticLaserBeams } from './StaticLaserBeams.tsx';

const BOARD_CORNERS = [
  '-left-9 -top-9 border-l-2 border-t-2',
  '-right-9 -top-9 border-r-2 border-t-2',
  '-bottom-9 -left-9 border-b-2 border-l-2',
  '-bottom-9 -right-9 border-b-2 border-r-2',
];

const FACING = { NORTH: 180, EAST: 270, SOUTH: 0, WEST: 90 } as const;

const BOLTS = ['left-1.5 top-1.5', 'right-1.5 top-1.5', 'bottom-1.5 left-1.5', 'bottom-1.5 right-1.5'];

interface MapLayoutProps {
  layout: MapLayoutData;
  robots?: MapRobot[];
  /** The board lasers firing in the phase being replayed, and a key that changes with every register. */
  laserBeams?: LaserBeamDto[];
  beamKey?: string;
}

export function MapLayout({ layout, robots = [], laserBeams, beamKey }: MapLayoutProps) {
  const validationErrors = useMemo(() => validateMapLayout(layout), [layout]);
  const staticBeams = useMemo(
    () => (validationErrors.length ? [] : staticLaserPaths(layoutBoard(layout))),
    [layout, validationErrors],
  );

  // Belts are matched across the whole map, because a belt at a board's edge can be fed from the next board.
  const belts = useMemo(
    () => (validationErrors.length ? new Map() : beltInputsByTile(layoutBoard(layout).tiles)),
    [layout, validationErrors],
  );

  if (validationErrors.length) return <p role="alert">Map layout is invalid</p>;

  const bounds = mapBounds(layout.boards);
  const beltAt = (board: (typeof layout.boards)[number]) => (x: number, y: number) =>
    belts.get(beltKey(board.x - bounds.x + x, board.y - bounds.y + y));

  return (
    <section
      aria-label="Map layout"
      className="relative isolate"
      style={{ width: bounds.width * TILE_PITCH - TILE_GAP, height: bounds.height * TILE_PITCH - TILE_GAP }}
    >
      {/* The board sits on a bolted steel plate. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-5 -z-10 rounded-xl bg-cover bg-center shadow-[inset_0_2px_0_rgba(255,255,255,0.18),inset_0_-3px_0_rgba(0,0,0,0.5),0_0_0_1px_rgba(0,0,0,0.6),0_40px_90px_rgba(0,0,0,0.9),0_0_140px_rgba(246,201,69,0.1)]"
        style={{
          backgroundImage: `linear-gradient(160deg, rgb(70 80 92 / 0.55), rgb(10 14 20 / 0.85)), url(${steelTexture})`,
        }}
      >
        {BOLTS.map((bolt) => (
          <span
            key={bolt}
            className={`absolute h-2.5 w-2.5 rounded-full bg-radial-[at_35%_35%] from-slate-200 via-slate-500 to-slate-900 shadow-[0_1px_2px_rgba(0,0,0,0.8)] ${bolt}`}
          />
        ))}
      </div>
      {layout.boards.map((board) => (
        <section
          key={board.boardId}
          aria-label={`${board.kind === 'start' ? 'Start' : 'Game'} board ${board.boardId}`}
          className="absolute"
          style={{ left: (board.x - bounds.x) * TILE_PITCH, top: (board.y - bounds.y) * TILE_PITCH }}
        >
          {board.kind === 'start' ? (
            <StartBoard layoutData={board.tiles} rotation={board.rotation} beltInputsAt={beltAt(board)} />
          ) : (
            <GameBoard layoutData={board.tiles} rotation={board.rotation} beltInputsAt={beltAt(board)} />
          )}
        </section>
      ))}
      <StaticLaserBeams beams={staticBeams} />
      {/* Overhead factory light falling on the board, brightest at the top. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-5 z-20 rounded-xl bg-radial-[ellipse_at_50%_-10%] from-white/14 via-white/[0.03] via-45% to-black/25 mix-blend-soft-light"
      />
      {/* Hazard-yellow brackets at the board's corners. */}
      {BOARD_CORNERS.map((corner) => (
        <span
          key={corner}
          aria-hidden="true"
          className={`pointer-events-none absolute h-6 w-6 border-hazard/80 drop-shadow-[0_0_6px_rgba(246,201,69,0.6)] ${corner}`}
        />
      ))}
      {laserBeams && laserBeams.length > 0 && (
        <LaserBeams
          beams={laserBeams}
          beamKey={beamKey}
          origin={bounds}
          colors={Object.fromEntries(robots.map((robot) => [robot.playerId, beamColor(robot.hue)]))}
        />
      )}
      {robots.map((robot) => {
        const play = describeRobotPlay(robot);
        return (
          <div
            key={robot.playerId}
            // Robots glide from tile to tile instead of jumping.
            className={`pointer-events-none absolute z-30 flex items-center justify-center duration-300 ease-in-out motion-reduce:transition-none ${
              robot.fx === 'dropping' ? 'robot-drop transition-none' : 'transition-[left,top]'
            } ${robot.fx === 'falling' ? 'robot-fall' : ''}`}
            style={{
              left: (robot.x - bounds.x) * TILE_PITCH,
              top: (robot.y - bounds.y) * TILE_PITCH,
              width: TILE_SIZE,
              height: TILE_SIZE,
            }}
          >
            {robot.celebrating && (
              <span aria-hidden="true" className="game-checkpoint-burst absolute -inset-4 rounded-full border-4 border-hazard" />
            )}
            <TurningRobot avatarId={robot.avatarId} direction={robot.direction} />
            {play && (
              <span
                key={play.text}
                aria-label={play.label}
                className="game-played-card absolute -top-6 left-1/2 whitespace-nowrap rounded-md bg-slate-950/90 px-2 py-0.5 text-[11px] font-black uppercase tracking-wider text-hazard shadow-[0_4px_12px_rgba(0,0,0,0.6)] ring-1 ring-hazard/50"
              >
                {play.text}
              </span>
            )}
            {robot.isCurrentPlayer && (
              <span
                aria-label="Your robot"
                className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-hazard px-1.5 text-[8px] font-black leading-3 tracking-wider text-text-dark shadow-[0_0_10px_rgba(246,201,69,0.8)] ring-1 ring-slate-950"
              >
                YOU
              </span>
            )}
          </div>
        );
      })}
    </section>
  );
}

/** Turns the short way round: a left turn from south never spins three quarters to the right. */
function TurningRobot({ avatarId, direction }: { avatarId: AvatarId; direction: Direction }) {
  const [facing, setFacing] = useState(direction);
  const [angle, setAngle] = useState<number>(FACING[direction]);
  if (direction !== facing) {
    setFacing(direction);
    setAngle(angle + ((((FACING[direction] - angle) % 360) + 540) % 360) - 180);
  }
  return <Robot avatarId={avatarId} rotation={angle} />;
}
