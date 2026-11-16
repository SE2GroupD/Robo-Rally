/* The map region takes focus so the arrow keys can pan the board. */
/* oxlint-disable jsx-a11y/no-noninteractive-tabindex, jsx-a11y/no-noninteractive-element-interactions */
import { Canvas } from '@react-three/fiber';
import { useCallback, useRef, useState } from 'react';
import { cn } from '../../../../../utils/cn';
import type { Board3DData } from '../../../data/board3d';
import { AVATAR_MAP } from '../../../data/avatars';
import { describeRobotPlay } from '../../../data/cardLabels.ts';
import { usePrefersReducedMotion } from '../../../hooks/usePrefersReducedMotion';
import type { LaserBeamDto, ResolutionPhase } from '../../../types/GameStateDto';
import type { MapRobot } from '../Map';
import { MapZoomControls } from '../MapZoomControls';
import { BoardScene } from './BoardScene.tsx';
import type { CameraHandle, ZoomRange } from './CameraRig';
import { RENDERER } from './sceneKit';

interface Board3DProps {
  board: Board3DData;
  robots: MapRobot[];
  phase?: ResolutionPhase;
  /** The board lasers firing in the phase being replayed, and a key that changes with every register. */
  laserBeams?: LaserBeamDto[];
  beamKey?: string;
  nextCheckpoint?: number;
  /** Called once the finished board has been drawn for the first time. */
  onShown?: () => void;
  /** Whether the game is on screen yet; until then the camera waits to settle in. */
  revealed?: boolean;
}

const ZOOM_STEP = 1.25;

export function Board3D({ board, robots, phase, laserBeams, beamKey, nextCheckpoint, onShown, revealed = true }: Board3DProps) {
  const still = usePrefersReducedMotion();
  const camera = useRef<CameraHandle>(null);
  const labels = useRef(new Map<string, HTMLElement>());
  const [viewport, setViewport] = useState<HTMLElement | null>(null);
  const [zoomRange, setZoomRange] = useState<ZoomRange>({ canZoomIn: true, canZoomOut: true });
  const [dragging, setDragging] = useState(false);
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);

  return (
    <>
      <MapZoomControls
        onZoomIn={() => camera.current?.zoomBy(1 / ZOOM_STEP)}
        onZoomOut={() => camera.current?.zoomBy(ZOOM_STEP)}
        {...zoomRange}
      />
      <section
        ref={setViewport}
        aria-label="Game map"
        data-phase={phase}
        tabIndex={0}
        className={cn(
          'absolute inset-0 touch-none select-none overflow-clip focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-hazard',
          dragging ? 'cursor-grabbing' : 'cursor-grab',
        )}
        onPointerDown={() => setDragging(true)}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
      >
        <Canvas
          // Nothing is drawn until the shaders are compiled in the background, so the page never freezes.
          frameloop={ready ? 'always' : 'never'}
          dpr={[1, 2]}
          {...RENDERER}
        >
          <BoardScene
            board={board}
            robots={robots}
            phase={phase}
            beams={laserBeams}
            beamKey={beamKey}
            still={still}
            camera={camera}
            keyTarget={viewport}
            onZoomRange={setZoomRange}
            labels={labels}
            onReady={onReady}
            onFirstFrame={onShown}
            settle={revealed}
            nextCheckpoint={nextCheckpoint}
          />
        </Canvas>
        <div className={cn('pointer-events-none absolute inset-0 overflow-clip', !ready && 'opacity-0')}>
          {robots.map((robot) => {
            const play = describeRobotPlay(robot);
            return (
              <div
                key={robot.playerId}
                ref={(element) => {
                  if (element) labels.current.set(robot.playerId, element);
                  else labels.current.delete(robot.playerId);
                }}
                className="absolute left-0 top-0 will-change-transform"
              >
                {/* Invisible: it names the robot for screen readers and marks where it stands. */}
                <img
                  src={AVATAR_MAP[robot.avatarId] ?? AVATAR_MAP[1]}
                  alt={`Robot Player ${robot.avatarId}`}
                  draggable={false}
                  className="absolute top-0 h-10 w-10 max-w-none -translate-x-1/2 opacity-0"
                />
                {play && (
                  <span
                    key={play.text}
                    aria-label={play.label}
                    className="game-played-card absolute bottom-4 left-0 whitespace-nowrap rounded-md bg-slate-950/90 px-2 py-0.5 text-[11px] font-black uppercase tracking-wider text-hazard shadow-[0_4px_12px_rgba(0,0,0,0.6)] ring-1 ring-hazard/50"
                  >
                    {play.text}
                  </span>
                )}
                {robot.isCurrentPlayer && (
                  <span
                    aria-label="Your robot"
                    className="absolute bottom-0 left-0 -translate-x-1/2 rounded-full bg-hazard px-1.5 text-[8px] font-black leading-3 tracking-wider text-text-dark shadow-[0_0_10px_rgba(246,201,69,0.8)] ring-1 ring-slate-950"
                  >
                    YOU
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
