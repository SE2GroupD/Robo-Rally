import { createPortal } from 'react-dom';
/* Scrollable map regions need focus for native keyboard scrolling and pointer handlers for panning. */
/* oxlint-disable jsx-a11y/no-noninteractive-tabindex, jsx-a11y/no-noninteractive-element-interactions */
import { useMapViewport } from '../../hooks/useMapViewport';
import { MapZoomControls } from './MapZoomControls';
import { cn } from '../../../../utils/cn';
import { MapLayout } from './MapLayout';
import type { MapLayoutData } from '../../types/MapLayout';
import { TileGrid } from './boards/TileGrid';
import { TILE_PITCH, validateMapLayout } from '../../data/boardGeometry';
import { gridBoard, layoutBoard } from '../../data/board3d';
import { useWebGLSupport } from '../../hooks/useWebGLSupport';
import { Component, lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AvatarId, Direction, TileData } from '../../types/Board';
import type { CardType } from '../../types/CardType';
import type { LaserBeamDto, ResolutionPhase } from '../../types/GameStateDto';

// three.js is large, so it loads only when a game is near (see board-3d/preload).
const Board3D = lazy(() => import('./board-3d/Board3D').then((module) => ({ default: module.Board3D })));

export interface MapRobot {
  playerId: string;
  x: number;
  y: number;
  direction: Direction;
  avatarId: AvatarId;
  hue: number;
  isCurrentPlayer?: boolean;
  /** The card this robot is playing in the register being replayed. */
  playedCard?: CardType;
  /** The card played in place of a SPAM or Trojan Horse `playedCard`, or of an Again that followed a Trojan Horse. */
  replacementCard?: CardType | null;
  /** SPAM cards the robot received in the phase being replayed. */
  damageTaken?: number;
  /** The robot rebooted in the phase being replayed (it fell, or a Worm activated). */
  rebooted?: boolean;
  /** Names of the robots this robot's laser hit, and of those whose lasers hit it, in the phase being replayed. */
  shot?: string[];
  hitBy?: string[];
  /** Set briefly when the robot reaches a checkpoint. */
  celebrating?: boolean;
  /** The robot is falling out of sight, or dropping in onto its reboot space. */
  fx?: 'falling' | 'dropping';
}

interface MapProps {
  viewControlsTarget?: HTMLElement | null;
  layout?: MapLayoutData;
  width: number;
  height: number;
  tiles: TileData[];
  robots: MapRobot[];
  currentPlayerId?: string;
  /** The replay phase being shown, so moving conveyors can light up. */
  phase?: ResolutionPhase;
  /** The board lasers firing in the phase being replayed, and a key that changes with every register. */
  laserBeams?: LaserBeamDto[];
  beamKey?: string;
  /** The checkpoint the player must reach next. */
  nextCheckpoint?: number;
  /** Called once the board is on screen, so the game can be revealed only when it is complete. */
  onShown?: () => void;
  /** Whether the game screen is showing yet, so the 3D camera can settle in as it appears. */
  revealed?: boolean;
}

const CELL_PX = TILE_PITCH;

function withRobots(tiles: TileData[], robots: MapRobot[], currentPlayerId?: string): TileData[] {
  const layout = tiles.map(({ robot: _robot, ...tile }) => tile);
  for (const robot of robots) {
    const robotField = {
      robot: {
        avatarId: robot.avatarId,
        hue: robot.hue,
        direction: robot.direction,
        isCurrentPlayer: robot.playerId === currentPlayerId,
      },
    };
    const index = layout.findIndex((tile) => tile.x === robot.x && tile.y === robot.y);
    if (index === -1) layout.push({ x: robot.x, y: robot.y, ...robotField });
    else layout[index] = { ...layout[index], ...robotField };
  }
  return layout;
}

/** The 3D board where the browser can draw it, otherwise the flat one. */
export function Map(props: MapProps) {
  const webgl = useWebGLSupport();
  const [view, setView] = useState<'2d' | '3d'>(() => {
    try {
      return localStorage.getItem('roborally.mapView') === '2d' ? '2d' : '3d';
    } catch {
      return '3d';
    }
  });
  const [failed3D, setFailed3D] = useState(false);
  const canRender3D = webgl && !failed3D;
  const showing3D = view === '3d' && canRender3D;
  const selectView = (next: '2d' | '3d') => {
    setView(next);
    try {
      localStorage.setItem('roborally.mapView', next);
    } catch {
      // The view still works when browser storage is unavailable.
    }
  };
  const { layout, width, height, tiles, robots, currentPlayerId, phase, laserBeams, beamKey, nextCheckpoint, onShown, revealed } =
    props;
  const board = useMemo(() => {
    if (!webgl) return null;
    if (!layout) return gridBoard(width, height, tiles);
    return validateMapLayout(layout).length ? null : layoutBoard(layout);
  }, [webgl, layout, width, height, tiles]);

  const flat = (
    <>
      <FlatMap {...props} />
      <Shown onShown={onShown} />
    </>
  );
  if (showing3D && !board)
    return (
      <>
        <p role="alert">Map layout is invalid</p>
        <Shown onShown={onShown} />
      </>
    );
  const controls = (
    <div
      className={cn(
        'flex shrink-0 gap-1 rounded-xl bg-slate-950/90 p-1.5 ring-1 ring-white/10 shadow-lg',
        !props.viewControlsTarget && 'absolute right-32 top-4 z-30',
      )}
      aria-label="Board view"
    >
      {(['2d', '3d'] as const).map((option) => (
        <button
          key={option}
          type="button"
          aria-label={`${option.toUpperCase()} view`}
          aria-pressed={option === (showing3D ? '3d' : '2d')}
          disabled={option === '3d' && !canRender3D}
          title={option === '3d' && !canRender3D ? '3D is unavailable in this browser' : `Switch to ${option.toUpperCase()}`}
          onClick={() => selectView(option)}
          className={cn(
            'h-9 min-w-11 rounded-lg px-2 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-hazard disabled:cursor-not-allowed disabled:opacity-40',
            option === (showing3D ? '3d' : '2d')
              ? 'bg-hazard text-slate-950'
              : 'bg-slate-800 text-metal-light hover:bg-slate-700',
          )}
        >
          {option.toUpperCase()}
        </button>
      ))}
      {!canRender3D && <output className="sr-only">3D is unavailable. Showing the 2D board.</output>}
    </div>
  );
  return (
    <>
      {props.viewControlsTarget ? createPortal(controls, props.viewControlsTarget) : controls}
      {showing3D && board ? (
        <Without3D fallback={flat} onFailure={() => setFailed3D(true)}>
          <Suspense>
            <Board3D
              board={board}
              robots={robots.map((robot) => ({ ...robot, isCurrentPlayer: robot.playerId === currentPlayerId }))}
              phase={phase}
              laserBeams={laserBeams}
              beamKey={beamKey}
              nextCheckpoint={nextCheckpoint}
              onShown={onShown}
              revealed={revealed}
            />
          </Suspense>
        </Without3D>
      ) : (
        flat
      )}
    </>
  );
}

/** Reports that a board drawn straight away is on screen. */
function Shown({ onShown }: { onShown?: () => void }) {
  useEffect(() => onShown?.(), [onShown]);
  return null;
}

/** Falls back to the flat board if the browser refuses to start 3D drawing after all. */
class Without3D extends Component<{ fallback: ReactNode; children: ReactNode; onFailure: () => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onFailure();
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function FlatMap({ width, height, tiles, robots, layout, currentPlayerId, phase, laserBeams, beamKey }: MapProps) {
  const {
    viewportRef,
    scale,
    isDragging,
    onZoomIn,
    onZoomOut,
    canZoomIn,
    canZoomOut,
    onKeyDown,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onLostPointerCapture,
    onDragStart,
  } = useMapViewport({ width: width * CELL_PX, height: height * CELL_PX });

  const robotsWithCurrentPlayer = robots.map((robot) => ({
    ...robot,
    isCurrentPlayer: robot.playerId === currentPlayerId,
  }));

  return (
    <>
      <MapZoomControls onZoomIn={onZoomIn} onZoomOut={onZoomOut} canZoomIn={canZoomIn} canZoomOut={canZoomOut} />
      <section
        ref={viewportRef}
        aria-label="Game map"
        data-phase={phase}
        tabIndex={0}
        className={cn(
          'game-no-scrollbar @container-size absolute inset-x-0 bottom-0 top-0 touch-none select-none overflow-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-hazard',
          isDragging ? 'cursor-grabbing' : 'cursor-grab',
        )}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onLostPointerCapture={onLostPointerCapture}
        onDragStart={onDragStart}
      >
        <div
          className="relative"
          style={{
            width: `calc(100% + ${width * CELL_PX * scale}px)`,
            height: `calc(100% + ${height * CELL_PX * scale}px)`,
          }}
        >
          <div
            className="absolute min-w-max origin-top-left"
            style={{ left: '50cqw', top: '50cqh', transform: `scale(${scale})` }}
          >
            {layout ? (
              <MapLayout layout={layout} robots={robotsWithCurrentPlayer} laserBeams={laserBeams} beamKey={beamKey} />
            ) : (
              <TileGrid layoutData={withRobots(tiles, robots, currentPlayerId)} width={width} height={height} />
            )}
          </div>
        </div>
      </section>
    </>
  );
}
