import { Canvas } from '@react-three/fiber';
import { Component, useEffect, useState, type ReactNode } from 'react';
import { gridBoard } from '../../../data/board3d';
import { usePrefersReducedMotion } from '../../../hooks/usePrefersReducedMotion';
import { BoardScene, type SceneRobot } from './BoardScene';
import { RENDERER } from './sceneKit';

// A self-contained demonstration: no real game state or player account is changed.
const BOARD = gridBoard(8, 7, [
  { x: 1, y: 1, conveyor: { direction: 'EAST', isExpress: true } },
  { x: 2, y: 1, conveyor: { direction: 'EAST', isExpress: true } },
  { x: 3, y: 1, conveyor: { direction: 'SOUTH', isExpress: true } },
  { x: 5, y: 1, gear: 'CLOCKWISE' },
  { x: 6, y: 2, checkpointNumber: 1 },
  { x: 0, y: 3, hasPit: true },
  { x: 3, y: 3, gear: 'COUNTERCLOCKWISE' },
  { x: 4, y: 3, hasAntenna: true },
  { x: 6, y: 4, conveyor: { direction: 'SOUTH', isExpress: false } },
  { x: 1, y: 5, checkpointNumber: 2 },
  { x: 3, y: 5, walls: { north: true } },
  { x: 7, y: 5, hasPit: true },
  { x: 6, y: 5, laser: { direction: 'WEST', beams: 1 } },
]);

const ROUTES: SceneRobot[][] = [
  [
    { playerId: 'red', avatarId: 1, x: 1, y: 2, direction: 'EAST' },
    { playerId: 'purple', avatarId: 2, x: 6, y: 2, direction: 'SOUTH' },
    { playerId: 'blue', avatarId: 6, x: 2, y: 5, direction: 'EAST' },
  ],
  [
    { playerId: 'red', avatarId: 1, x: 2, y: 2, direction: 'EAST' },
    { playerId: 'purple', avatarId: 2, x: 6, y: 3, direction: 'SOUTH' },
    { playerId: 'blue', avatarId: 6, x: 3, y: 5, direction: 'EAST' },
  ],
  [
    { playerId: 'red', avatarId: 1, x: 3, y: 2, direction: 'SOUTH' },
    { playerId: 'purple', avatarId: 2, x: 6, y: 4, direction: 'WEST' },
    { playerId: 'blue', avatarId: 6, x: 4, y: 5, direction: 'NORTH' },
  ],
  [
    { playerId: 'red', avatarId: 1, x: 3, y: 3, direction: 'WEST' },
    { playerId: 'purple', avatarId: 2, x: 5, y: 4, direction: 'NORTH' },
    { playerId: 'blue', avatarId: 6, x: 4, y: 4, direction: 'WEST' },
  ],
  [
    { playerId: 'red', avatarId: 1, x: 2, y: 3, direction: 'WEST' },
    { playerId: 'purple', avatarId: 2, x: 5, y: 3, direction: 'NORTH' },
    { playerId: 'blue', avatarId: 6, x: 3, y: 4, direction: 'WEST' },
  ],
  [
    { playerId: 'red', avatarId: 1, x: 1, y: 3, direction: 'NORTH' },
    { playerId: 'purple', avatarId: 2, x: 5, y: 2, direction: 'EAST' },
    { playerId: 'blue', avatarId: 6, x: 2, y: 4, direction: 'SOUTH' },
  ],
];

class SceneFallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Decorative background only. The existing image remains available as a fallback. */
export default function MenuAttractScene() {
  const reducedMotion = usePrefersReducedMotion();
  const [step, setStep] = useState(0);
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden');
  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  useEffect(() => {
    if (reducedMotion || !visible) return;
    const timer = window.setInterval(() => setStep((value) => (value + 1) % (ROUTES.length * 3)), 1200);
    return () => window.clearInterval(timer);
  }, [reducedMotion, visible]);

  if (reducedMotion || typeof window.WebGLRenderingContext === 'undefined') return null;
  return (
    <SceneFallback>
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute inset-y-0 right-0 w-full lg:w-[72%]">
          <Canvas {...RENDERER} dpr={[1, 1.5]} frameloop={visible ? 'always' : 'never'}>
            <BoardScene
              board={BOARD}
              robots={ROUTES[0].map((_, index) => ROUTES[Math.floor((step + 2 - index) / 3) % ROUTES.length][index])}
              settle
              cameraTilt={0.96}
              cameraAzimuth={0.46}
              interactive={false}
            />
          </Canvas>
          <div className="absolute inset-0 bg-linear-to-t from-slate-950/45 via-transparent to-transparent" />
        </div>
        <div className="absolute bottom-8 right-10 hidden text-right lg:block">
          <p className="m-0 text-[10px] font-black uppercase tracking-[0.3em] text-cyan-300/80">Factory floor</p>
          <p className="mt-1 text-xs font-semibold tracking-wider text-slate-400">Robots in motion</p>
        </div>
      </div>
    </SceneFallback>
  );
}
