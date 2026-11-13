import { createRoot, extend } from '@react-three/fiber';
import * as THREE from 'three';
import { gridBoard } from '../../../data/board3d';
import { BoardScene, type SceneRobot } from './BoardScene.tsx';
import { RENDERER } from './sceneKit';

/** One of everything a board can hold, so every shader the game needs gets compiled. */
const SAMPLE = gridBoard(4, 3, [
  { x: 0, y: 0, hasPit: true },
  { x: 1, y: 0, conveyor: { direction: 'EAST', isExpress: true } },
  { x: 2, y: 0, gear: 'CLOCKWISE', walls: { north: true } },
  { x: 3, y: 0, gear: 'COUNTERCLOCKWISE' },
  { x: 0, y: 1, checkpointNumber: 1 },
  { x: 1, y: 1, checkpointNumber: 2 },
  { x: 2, y: 2, checkpointNumber: 3 },
  { x: 2, y: 1, hasAntenna: true },
  { x: 3, y: 1, pushPanel: { direction: 'SOUTH', activeRegisters: [1] } },
  { x: 0, y: 2, isSpawnPoint: true, onStartBoard: true },
  { x: 1, y: 2, rebootToken: { direction: 'NORTH' } },
  { x: 3, y: 2, laser: { direction: 'NORTH', beams: 2 }, walls: { south: true } },
]);
const SAMPLE_BEAMS = [{ x: 3, y: 2, direction: 'NORTH' as const, endX: 3, endY: 1, beams: 2, hitPlayerId: 'sample' }];
const SAMPLE_ROBOTS: SceneRobot[] = [{ playerId: 'sample', x: 1, y: 2, direction: 'NORTH', avatarId: 1, isCurrentPlayer: true }];

let warming: Promise<void> | undefined;

/**
 * Compiles the board's shaders on a hidden canvas ahead of the game. Browsers keep compiled shaders,
 * so the real board, built from the same settings, is ready to draw almost at once.
 */
export function warmUpBoard3D(): Promise<void> {
  warming ??= compileSample().catch(() => undefined);
  return warming;
}

async function compileSample() {
  // <Canvas> registers three's objects itself; a bare root has to do it.
  extend(THREE as never);
  const root = createRoot(document.createElement('canvas'));
  await root.configure({ ...RENDERER, frameloop: 'never', size: { width: 64, height: 64, top: 0, left: 0 } });
  await new Promise<void>((resolve) =>
    root.render(
      <BoardScene
        board={SAMPLE}
        robots={SAMPLE_ROBOTS}
        beams={SAMPLE_BEAMS}
        beamKey="warm-up"
        nextCheckpoint={2}
        onReady={resolve}
      />,
    ),
  );
  root.unmount();
}
