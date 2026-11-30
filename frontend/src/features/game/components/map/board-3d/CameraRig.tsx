import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react';
import type { PerspectiveCamera } from 'three';
import { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import { approach, fitDistance, type Board3DData } from '../../../data/board3d';
import { useSceneSettings } from './sceneKit';

export interface CameraHandle {
  /** Below 1 moves in, above 1 moves out. */
  zoomBy: (factor: number) => void;
}

export interface ZoomRange {
  canZoomIn: boolean;
  canZoomOut: boolean;
}

interface CameraRigProps {
  board: Pick<Board3DData, 'width' | 'height'>;
  handle?: Ref<CameraHandle>;
  /** Arrow keys pressed while this element has focus pan the board. */
  keyTarget?: HTMLElement | null;
  onZoomRange?: (range: ZoomRange) => void;
  /** False holds the opening view further out; true lets it settle slowly onto the board. */
  settle?: boolean;
  tilt?: number;
  azimuth?: number;
  interactive?: boolean;
}

/** The camera's angle from straight down when the board is first shown. */
export const CAMERA_TILT = 0.72;
const CLOSEST = 0.3;
const FARTHEST = 1.7;
const ZOOM_RATE = 12;
const SWOOP_FROM = 1.5;
/** Far gentler than a zoom step: the opening view drifts in over about a second. */
const SWOOP_RATE = 2.6;

/** Drag to pan, wheel or pinch to zoom, right-drag to turn; the board is fitted to the view until the player moves it. */
export function CameraRig({
  board,
  handle,
  keyTarget,
  onZoomRange,
  settle = true,
  tilt = CAMERA_TILT,
  azimuth = 0,
  interactive = true,
}: CameraRigProps) {
  const get = useThree((state) => state.get);
  const size = useThree((state) => state.size);
  const { still } = useSceneSettings();
  // Three.js objects are changed in place every frame, so they live outside React's state.
  const controls = useRef<MapControls>(null!);
  const moved = useRef(false);
  const zoomGoal = useRef<number | null>(null);
  const swooping = useRef(false);
  const range = useRef('');
  const shown = useRef(false);

  // Before the first frame, so every frame has controls to drive.
  useLayoutEffect(() => {
    const { camera, gl } = get();
    const created = new MapControls(camera, gl.domElement);
    created.enabled = interactive;
    created.dampingFactor = 0.12;
    created.zoomToCursor = true;
    created.minPolarAngle = 0.12;
    created.maxPolarAngle = 1.05;
    created.minAzimuthAngle = -Math.PI / 3;
    created.maxAzimuthAngle = Math.PI / 3;
    const onStart = () => {
      moved.current = true;
      zoomGoal.current = null;
      swooping.current = false;
    };
    created.addEventListener('start', onStart);
    controls.current = created;
    return () => {
      created.removeEventListener('start', onStart);
      created.dispose();
    };
  }, [get, interactive]);

  useEffect(() => {
    controls.current.enableDamping = !still;
  }, [still]);

  useEffect(() => {
    if (!keyTarget) return;
    const current = controls.current;
    current.listenToKeyEvents(keyTarget);
    return () => current.stopListenToKeyEvents();
  }, [keyTarget]);

  const { width, height } = board;
  useEffect(() => {
    const camera = get().camera as PerspectiveCamera;
    const current = controls.current;
    const fit = fitDistance({ width, height }, size, camera.fov, tilt);
    current.minDistance = fit * CLOSEST;
    current.maxDistance = fit * FARTHEST;
    if (moved.current) return;
    // The first view swoops in from further out; until the first frame, every refit restarts it.
    const swoop = !still && !shown.current;
    const distance = swoop ? fit * SWOOP_FROM : fit;
    current.target.set(0, 0, 0);
    const horizontal = Math.sin(tilt) * distance;
    camera.position.set(Math.sin(azimuth) * horizontal, Math.cos(tilt) * distance, Math.cos(azimuth) * horizontal);
    camera.lookAt(0, 0, 0);
    current.update();
    zoomGoal.current = swoop ? fit : null;
    swooping.current = swoop;
  }, [width, height, size, get, still, tilt, azimuth]);

  useImperativeHandle(
    handle,
    () => ({
      zoomBy: (factor) => {
        const { minDistance, maxDistance, target } = controls.current;
        moved.current = true;
        swooping.current = false;
        zoomGoal.current = Math.min(maxDistance, Math.max(minDistance, get().camera.position.distanceTo(target) * factor));
      },
    }),
    [get],
  );

  useFrame(({ camera }, delta) => {
    shown.current = true;
    const current = controls.current;
    const target = current.target;
    if (zoomGoal.current !== null && (settle || !swooping.current)) {
      const offset = camera.position.clone().sub(target);
      const rate = swooping.current ? SWOOP_RATE : ZOOM_RATE;
      const next = still ? zoomGoal.current : approach(offset.length(), zoomGoal.current, rate, delta);
      camera.position.copy(target).add(offset.setLength(next));
      if (Math.abs(next - zoomGoal.current) < 0.01) zoomGoal.current = null;
    }
    current.update(delta);

    // Panning stops once the middle of the view reaches the board's edge, so the board can't be lost.
    const x = Math.min(width / 2, Math.max(-width / 2, target.x));
    const z = Math.min(height / 2, Math.max(-height / 2, target.z));
    camera.position.x += x - target.x;
    camera.position.z += z - target.z;
    target.x = x;
    target.z = z;

    const distance = camera.position.distanceTo(target);
    const next = { canZoomIn: distance > current.minDistance + 0.01, canZoomOut: distance < current.maxDistance - 0.01 };
    const key = `${next.canZoomIn}${next.canZoomOut}`;
    if (key !== range.current) {
      range.current = key;
      onZoomRange?.(next);
    }
  });

  return null;
}
