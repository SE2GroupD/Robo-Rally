import { useThree, type RootState } from '@react-three/fiber';
import { act, create } from '@react-three/test-renderer';
import { createRef, useEffect, type ComponentProps } from 'react';
import type * as Three from 'three';
import type { Group, Mesh, MeshStandardMaterial, Sprite } from 'three';
import { BoardScene, type SceneRobot } from '../../features/game/components/map/board-3d/BoardScene';
import type { CameraHandle } from '../../features/game/components/map/board-3d/CameraRig';
import { beltMaterial, shapedBeltMaterials } from '../../features/game/components/map/board-3d/sceneKit';
import type { AvatarId } from '../../features/game/types/Board';
import { directionYaw, gridBoard, layoutBoard } from '../../features/game/data/board3d';
import { beamLength, beamReach, firedByRobot } from '../../features/game/data/laserBeams';
import { stubCanvas2d } from '../fixtures/canvas2d';
import { defaultMapLayout } from '../fixtures/mapLayouts';

const compiling = vi.hoisted(() => ({ next: () => Promise.resolve() as Promise<unknown> }));

// The test renderer's stand-in WebGL cannot compile shaders, so each test decides when compiling ends.
vi.mock('three', async (importOriginal) => {
  const three = await importOriginal<typeof Three>();
  class WebGLRenderer extends three.WebGLRenderer {
    constructor(...args: ConstructorParameters<typeof three.WebGLRenderer>) {
      super(...args);
      this.compileAsync = () => compiling.next() as never;
    }
  }
  return { ...three, WebGLRenderer };
});

const board = gridBoard(5, 3, [
  { x: 0, y: 0, hasPit: true },
  { x: 1, y: 0, conveyor: { direction: 'EAST', isExpress: true } },
  { x: 1, y: 1, conveyor: { direction: 'NORTH' } },
  { x: 2, y: 0, gear: 'CLOCKWISE', walls: { north: true, west: true } },
  { x: 2, y: 1, gear: 'COUNTERCLOCKWISE' },
  { x: 3, y: 0, checkpointNumber: 2 },
  { x: 3, y: 1, hasAntenna: true },
  { x: 4, y: 0, pushPanel: { direction: 'SOUTH', activeRegisters: [2, 4] } },
  { x: 4, y: 1, isSpawnPoint: true },
]);

const me: SceneRobot = { playerId: 'me', x: 0, y: 2, direction: 'NORTH', avatarId: 2, isCurrentPlayer: true };

let state: RootState;
const keepState = (current: RootState) => {
  state = current;
};
function Probe({ onState }: { onState: (state: RootState) => void }) {
  const current = useThree();
  useEffect(() => onState(current));
  return null;
}

type SceneProps = ComponentProps<typeof BoardScene>;

async function renderScene(props: Partial<SceneProps> = {}) {
  const renderer = await create(
    <>
      <BoardScene board={board} robots={[me]} {...props} />
      <Probe onState={keepState} />
    </>,
  );
  const frames = (count: number, delta = 0.1) =>
    act(async () => {
      await renderer.advanceFrames(count, delta);
    });
  const rerender = (next: Partial<SceneProps>) =>
    act(async () => {
      await renderer.update(
        <>
          <BoardScene board={board} robots={[me]} {...props} {...next} />
          <Probe onState={keepState} />
        </>,
      );
    });
  const find = <T,>(name: string) => renderer.scene.findByProps({ name }).instance as T;
  return { renderer, frames, rerender, find };
}

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
beforeEach(() => stubCanvas2d());
afterEach(() => vi.restoreAllMocks());

describe('BoardScene', () => {
  it('renders the distinct appearance selected for each robot', async () => {
    const robots: SceneRobot[] = ([1, 2, 3, 4, 5, 6] as const).map((avatarId, index) => ({
      ...me,
      playerId: `player-${avatarId}`,
      avatarId,
      x: index,
      isCurrentPlayer: false,
    }));
    const { renderer } = await renderScene({ robots });
    for (const name of [
      'red tracked robot',
      'purple hammer robot',
      'orange screen robot',
      'green racer robot',
      'yellow boxing robot',
      'blue saucer robot',
    ]) {
      expect(renderer.scene.findByProps({ name })).toBeDefined();
    }
    await renderer.unmount();
  });

  it('builds every kind of board element', async () => {
    const { renderer, find } = await renderScene();

    for (const name of [
      'pit',
      'express turning conveyor east',
      'regular conveyor north',
      'gear turning right',
      'gear turning left',
      'wall north',
      'wall west',
      'checkpoint 2',
      'antenna',
      'push panel south',
      'spawn point',
      'plate',
      'robot 2',
      'your robot',
    ]) {
      expect(find(name), name).toBeDefined();
    }
    expect(renderer.scene.findAllByProps({ name: 'wall south' })).toHaveLength(0);
    await renderer.unmount();
  });

  it('builds a belt that is fed from the side as a corner, with rails round the outside of the bend', async () => {
    const { renderer, find } = await renderScene();

    const turning = find<Group>('express turning conveyor east');
    // The belt surface, then the rails: the outer side and end of the bend, and the corners beside the openings.
    expect(turning.children.length).toBeGreaterThan(2);
    expect(find<Group>('regular conveyor north').children).toHaveLength(3);
    await renderer.unmount();
  });

  it('slides the arrows along a belt that turns, round the bend, and holds them still on request', async () => {
    const { renderer, frames, rerender, find } = await renderScene();
    const arrows = () =>
      find<Group>('express turning conveyor east').children.filter((child) => child.position.y > 0.14 && child.position.y < 0.15);
    await frames(1);
    // An express belt that turns shows three arrows, all fed from the one side.
    expect(arrows()).toHaveLength(3);
    // Both the arrows and the surface under them are see-through; the arrows must be drawn last or they vanish.
    const surface = find<Group>('express turning conveyor east').children.find(
      (child) => Math.abs(child.position.y - 0.132) < 1e-6,
    )!;
    arrows().forEach((arrow) => expect(arrow.renderOrder).toBeGreaterThan(surface.renderOrder));

    const before = arrows().map((arrow) => arrow.position.clone());
    await frames(3);
    const after = arrows().map((arrow) => arrow.position.clone());
    expect(after.some((position, index) => position.distanceTo(before[index]) > 0.001)).toBe(true);

    await rerender({ still: true });
    await frames(1);
    const held = arrows().map((arrow) => arrow.position.clone());
    await frames(3);
    arrows().forEach((arrow, index) => expect(arrow.position.distanceTo(held[index])).toBeLessThan(1e-6));
    await renderer.unmount();
  });

  it('builds a belt that other belts run into as a joining piece with its own rails', async () => {
    const merging = gridBoard(4, 3, [
      { x: 0, y: 1, conveyor: { direction: 'EAST' } },
      { x: 1, y: 1, conveyor: { direction: 'EAST' } },
      { x: 1, y: 2, conveyor: { direction: 'NORTH' } },
      { x: 3, y: 0, conveyor: { direction: 'SOUTH', isExpress: true } },
      { x: 2, y: 0, conveyor: { direction: 'EAST', isExpress: true } },
    ]);
    const { renderer, frames, find } = await renderScene({ board: merging, robots: [] });

    // The belt at (1, 1) is fed from behind and from below.
    const joining = find<Group>('regular joining conveyor east');
    expect(joining.children.length).toBeGreaterThan(1);

    // Two arrows run straight on from behind, and one small one trickles in from the side belt.
    await frames(1);
    const arrows = joining.children.filter((child) => child.position.y > 0.14 && child.position.y < 0.15);
    expect(arrows).toHaveLength(3);
    expect(find('regular conveyor east')).toBeDefined();
    expect(find('regular conveyor north')).toBeDefined();
    expect(find('express turning conveyor south')).toBeDefined();
    await renderer.unmount();
  });

  it('shades the start board darker than the game boards', async () => {
    const { renderer } = await renderScene({ board: layoutBoard(defaultMapLayout), robots: [] });
    const floors = renderer.scene
      .findAll((node) => node.type === 'Mesh' && (node.instance as Mesh).geometry.type === 'BoxGeometry')
      .map((node) => ((node.instance as Mesh).material as MeshStandardMaterial).color.getHexString());

    expect(new Set(floors).size).toBeGreaterThan(1);
    await renderer.unmount();
  });

  it('glides a robot to its new tile and turns it the short way round', async () => {
    const { renderer, frames, rerender, find } = await renderScene();
    const robot = find<Group>('robot 2');
    const startX = robot.position.x;

    await rerender({ robots: [{ ...me, x: 2, direction: 'WEST' }] });
    await frames(1, 0.05);
    expect(robot.position.x).toBeGreaterThan(startX);
    expect(robot.position.x).toBeLessThan(startX + 2);

    await frames(30);
    expect(robot.position.x).toBeCloseTo(startX + 2);
    // North to west is a quarter turn left.
    expect(robot.rotation.y).toBeCloseTo(Math.PI / 2);
    await renderer.unmount();
  });

  it('keeps everything still when the player asks for less motion', async () => {
    const { renderer, frames, rerender, find } = await renderScene({ still: true });
    const robot = find<Group>('robot 2');
    const gear = find<Group>('gear turning right').children[0];
    const belt = beltMaterial(false).map!;
    const beltOffset = belt.offset.y;

    await rerender({ robots: [{ ...me, x: 3, direction: 'EAST', celebrating: true }] });
    await frames(1);
    expect(robot.position.x).toBeCloseTo(find<Group>('plate').position.x + 1);
    expect(robot.rotation.y).toBeCloseTo(-Math.PI / 2);
    expect(gear.rotation.y).toBe(0);
    expect(belt.offset.y).toBe(beltOffset);
    // The checkpoint ring still shows, it just does not grow.
    expect(find<Mesh>('checkpoint burst').visible).toBe(true);
    expect(robot.position.y).toBeCloseTo(0.12);
    await renderer.unmount();
  });

  it('spins gears and runs the belts, faster and brighter in their phase', async () => {
    const { renderer, frames, rerender, find } = await renderScene();
    const right = find<Group>('gear turning right').children[0];
    const left = find<Group>('gear turning left').children[0];

    await frames(2);
    expect(right.rotation.y).toBeLessThan(0);
    expect(left.rotation.y).toBeGreaterThan(0);
    expect(beltMaterial(false).emissiveIntensity).toBeLessThan(1);

    await rerender({ phase: 'EXPRESS_BELT' });
    await frames(1);
    expect(beltMaterial(true).emissiveIntensity).toBeGreaterThan(1);
    expect(beltMaterial(false).emissiveIntensity).toBeLessThan(1);
    // The belt that turns lights up with the other express belts.
    expect(shapedBeltMaterials(true)[0].emissiveIntensity).toBeGreaterThan(1);

    await rerender({ phase: 'BELT' });
    await frames(1);
    expect(beltMaterial(false).emissiveIntensity).toBeGreaterThan(1);
    await renderer.unmount();
  });

  it('works the push panels in their phase', async () => {
    const { renderer, frames, rerender, find } = await renderScene({ phase: 'PUSH_PANEL' });
    await frames(1);
    const piston = find<Group>('push panel south').children[1];
    expect(piston.position.z).toBeGreaterThanOrEqual(-0.37);

    await rerender({ phase: 'PUSH_PANEL', still: true });
    await frames(1);
    expect(piston.position.z).toBeCloseTo(-0.37);
    await renderer.unmount();
  });

  it('keeps register labels above the pistons in all four push directions', async () => {
    const directions = ['NORTH', 'EAST', 'SOUTH', 'WEST'] as const;
    const panels = directions.map((direction, x) => ({
      x,
      y: 0,
      pushPanel: { direction, activeRegisters: x % 2 === 0 ? [1, 3, 5] : [2, 4] },
    }));
    const { renderer, frames, find } = await renderScene({
      board: gridBoard(4, 1, panels),
      robots: [],
      phase: 'PUSH_PANEL',
    });

    for (const { pushPanel } of panels) {
      const panel = find<Group>(`push panel ${pushPanel.direction.toLowerCase()}`);
      const label = panel.getObjectByName(`push panel registers ${pushPanel.activeRegisters.join(' ')}`) as Sprite;
      expect(label.isSprite).toBe(true);
      expect(label.parent).toBe(panel);
      expect(label.position.y).toBeGreaterThan(panel.children[1].position.y);
      const position = label.getWorldPosition(label.position.clone());
      await frames(1);
      expect(label.getWorldPosition(label.position.clone())).toEqual(position);
    }

    await renderer.unmount();
  });

  it('bursts a ring out of a robot that reaches a checkpoint, twice, then stops', async () => {
    const { renderer, frames, rerender, find } = await renderScene();
    const ring = find<Mesh>('checkpoint burst');
    await frames(1);
    expect(ring.visible).toBe(false);

    await rerender({ robots: [{ ...me, celebrating: true }] });
    await frames(5);
    expect(ring.visible).toBe(true);
    expect(ring.scale.x).toBeGreaterThan(0.4);

    await frames(20);
    expect(ring.visible).toBe(false);

    await rerender({ robots: [{ ...me, celebrating: false }] });
    await frames(1);
    expect(ring.visible).toBe(false);
    await renderer.unmount();
  });

  it('draws an unknown avatar in the first robot colours and leaves out the "you" ring for others', async () => {
    const { renderer } = await renderScene({
      robots: [{ ...me, avatarId: 9 as AvatarId, isCurrentPlayer: false }],
    });
    expect(renderer.scene.findAllByProps({ name: 'your robot' })).toHaveLength(0);
    expect(renderer.scene.findByProps({ name: 'robot 9' })).toBeDefined();
    await renderer.unmount();
  });

  it('keeps each robot label over its robot', async () => {
    const label = document.createElement('div');
    const labels = { current: new Map([['me', label]]) };
    const { renderer, frames, rerender } = await renderScene({
      labels,
      robots: [me, { ...me, playerId: 'rival', avatarId: 3, isCurrentPlayer: false }],
    });
    await frames(1);
    expect(label.style.transform).toMatch(/^translate\(-?[\d.]+px, -?[\d.]+px\)$/);

    // A robot that leaves stops being tracked.
    await rerender({ labels, robots: [] });
    label.style.transform = '';
    await frames(1);
    expect(label.style.transform).toBe('');
    await renderer.unmount();
  });
});

describe('Checkpoints', () => {
  const course = gridBoard(3, 1, [
    { x: 0, y: 0, checkpointNumber: 1 },
    { x: 1, y: 0, checkpointNumber: 2 },
    { x: 2, y: 0, checkpointNumber: 3 },
  ]);

  it('light up the one to reach next and dim the rest', async () => {
    const { renderer, frames, find } = await renderScene({ board: course, robots: [], nextCheckpoint: 2 });
    await frames(2);

    expect(find('checkpoint 1 reached')).toBeDefined();
    expect(find('checkpoint 3 later')).toBeDefined();
    const beam = find<Mesh>('next checkpoint beam');
    expect(beam.parent!.name).toBe('checkpoint 2 next');
    expect((beam.material as MeshStandardMaterial).opacity).toBeGreaterThan(0);
    expect(renderer.scene.findAllByProps({ name: 'next checkpoint beam' })).toHaveLength(1);
    await renderer.unmount();
  });

  it('look alike when there is no race progress yet, and hold still on request', async () => {
    const { renderer, frames, find } = await renderScene({ board: course, robots: [], still: true });
    await frames(1);

    expect(find('checkpoint 2')).toBeDefined();
    expect(renderer.scene.findAllByProps({ name: 'next checkpoint beam' })).toHaveLength(0);
    await renderer.unmount();
  });
});

describe('BoardScene warm-up', () => {
  it('reports its first frame once', async () => {
    const onFirstFrame = vi.fn();
    const { renderer, frames } = await renderScene({ onFirstFrame });
    await frames(3);
    expect(onFirstFrame).toHaveBeenCalledTimes(1);
    await renderer.unmount();
  });

  it('reports ready once the shaders are compiled', async () => {
    const onReady = vi.fn();
    const { renderer } = await renderScene({ onReady });
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
    await renderer.unmount();
  });

  it('stays quiet if the board goes away before compiling finishes', async () => {
    let finish!: () => void;
    compiling.next = () => new Promise((resolve) => (finish = () => resolve(undefined)));
    const onReady = vi.fn();
    const { renderer } = await renderScene({ onReady });
    await renderer.unmount();
    finish();
    await Promise.resolve();
    expect(onReady).not.toHaveBeenCalled();
    compiling.next = () => Promise.resolve();
  });
});

describe('CameraRig', () => {
  it('fits the board in view, then eases the zoom between its limits', async () => {
    const camera = createRef<CameraHandle>();
    const onZoomRange = vi.fn();
    const { renderer, frames } = await renderScene({ camera, onZoomRange });
    const target = { x: 0, y: 0, z: 0 };
    const distance = () => state.camera.position.distanceTo(target as never);
    // The first view swoops in from further out.
    const start = distance();
    await frames(40);
    const fitted = distance();
    expect(start / fitted).toBeCloseTo(1.5, 2);
    expect(fitted).toBeGreaterThan(0);
    expect(onZoomRange).toHaveBeenLastCalledWith({ canZoomIn: true, canZoomOut: true });

    camera.current!.zoomBy(0.8);
    await frames(1, 0.02);
    expect(distance()).toBeLessThan(fitted);
    expect(distance()).toBeGreaterThan(fitted * 0.8);

    camera.current!.zoomBy(0.01);
    await frames(40);
    expect(distance()).toBeCloseTo(fitted * 0.3, 1);
    expect(onZoomRange).toHaveBeenLastCalledWith({ canZoomIn: false, canZoomOut: true });
    await renderer.unmount();
  });

  it('holds the opening view out until the board is revealed, then settles in slowly', async () => {
    const { renderer, frames, rerender } = await renderScene({ settle: false });
    const distance = () => state.camera.position.length();
    const start = distance();
    await frames(10);
    expect(distance()).toBeCloseTo(start);

    await rerender({ settle: true });
    await frames(1, 0.1);
    // Gentler than a zoom step: still most of the way out after a tenth of a second.
    expect(distance()).toBeLessThan(start);
    expect(distance()).toBeGreaterThan(start * 0.85);
    await frames(60);
    expect(distance()).toBeCloseTo(start / 1.5, 1);
    await renderer.unmount();
  });

  it('zooms in one step when motion is reduced', async () => {
    const camera = createRef<CameraHandle>();
    const { renderer, frames } = await renderScene({ camera, still: true });
    await frames(1);
    const fitted = state.camera.position.length();

    camera.current!.zoomBy(1.25);
    await frames(1);
    expect(state.camera.position.length()).toBeCloseTo(fitted * 1.25);
    await renderer.unmount();
  });

  it('stops refitting once the player has moved the view', async () => {
    const { renderer, frames, rerender } = await renderScene();
    await frames(1);
    const canvas = state.gl.domElement;
    // Zooming toward the cursor needs to know where the canvas sits.
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: state.size.width, height: state.size.height }) as DOMRect;
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -200 }));
    await frames(5);
    const moved = state.camera.position.clone();

    await rerender({ board: gridBoard(12, 12, []) });
    await frames(1);
    expect(state.camera.position.distanceTo(moved)).toBeLessThan(0.5);
    await renderer.unmount();
  });

  it('pans with the arrow keys while the map has focus', async () => {
    const keyTarget = document.createElement('section');
    const { renderer, frames } = await renderScene({ keyTarget });
    await frames(1);
    const before = state.camera.position.clone();

    keyTarget.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', key: 'ArrowRight' }));
    await frames(5);
    expect(state.camera.position.x).not.toBeCloseTo(before.x);
    await renderer.unmount();
  });
});

describe('Reboot tokens, lasers and falling robots', () => {
  const course = gridBoard(5, 3, [
    { x: 0, y: 0, rebootToken: { direction: 'EAST' } },
    { x: 1, y: 0, laser: { direction: 'SOUTH', beams: 2 }, walls: { north: true } },
    { x: 2, y: 0, hasPit: true },
  ]);
  const beam = { x: 1, y: 0, direction: 'SOUTH' as const, endX: 1, endY: 2, beams: 2, hitPlayerId: 'me' };

  it('draws a reboot token pointing the way it pushes, and a laser with a barrel for each beam', async () => {
    const { renderer, find } = await renderScene({ board: course, robots: [] });

    expect(find<Group>('reboot token east').rotation.y).toBeCloseTo(directionYaw('EAST'));
    const laser = find<Group>('laser south x2');
    expect(laser.rotation.y).toBeCloseTo(directionYaw('SOUTH'));
    expect(find<Group>('static laser beam south').children.map((ray) => ray.position.x)).toEqual([-0.09, 0.09]);
    expect(
      renderer.scene.findAll((node) => node.type === 'Mesh' && (node.instance as Mesh).geometry.type === 'CylinderGeometry')
        .length,
    ).toBeGreaterThan(3);
    await renderer.unmount();
  });

  it('shoots a beam out of the laser, flashes where it ends and lets it fade', async () => {
    const { renderer, frames, rerender, find } = await renderScene({ board: course, robots: [], beams: [beam], beamKey: 'r1' });
    const root = find<Group>('laser beam south').children[0];
    expect(find<Group>('laser beam south').children.map((ray) => ray.position.x)).toEqual([-0.09, 0.09]);
    const core = root.children[0] as Mesh;

    await frames(1, 0.03);
    expect(root.visible).toBe(true);
    expect(core.scale.y).toBeGreaterThan(0);
    expect(core.scale.y).toBeLessThan(1);
    await frames(3, 0.05); // fully out
    expect(core.scale.y).toBeCloseTo(1);
    expect((root.children[2] as Mesh).visible).toBe(true);

    await frames(10, 0.1); // faded away
    expect(root.visible).toBe(false);

    await rerender({ board: course, robots: [], beams: [], beamKey: 'r1' });
    expect(renderer.scene.findAllByProps({ name: 'laser beam south' })).toHaveLength(0);
    await renderer.unmount();
  });

  it('reaches to the middle of a robot it hit and to the edge of the tile when a wall stopped it', () => {
    expect(beamReach(beam)).toBe(2);
    expect(beamReach({ ...beam, hitPlayerId: null })).toBe(2.5);
    expect(beamReach({ ...beam, endX: 1, endY: 0, hitPlayerId: null })).toBe(0.5);
  });

  it('sinks a falling robot out of sight', async () => {
    const { renderer, frames, rerender, find } = await renderScene();
    const robot = find<Group>('robot 2');

    await rerender({ robots: [{ ...me, fx: 'falling' }] });
    await frames(1, 0.05);
    expect(robot.visible).toBe(true);
    expect(robot.position.y).toBeCloseTo(0.12); // it waits a beat first
    await frames(3, 0.2);
    expect(robot.position.y).toBeLessThan(0);
    expect(robot.scale.x).toBeLessThan(1.3);

    await frames(3, 0.2);
    expect(robot.visible).toBe(false);
    await renderer.unmount();
  });

  it('drops a rebooted robot in from above onto its tile, with a shockwave when it lands', async () => {
    const { renderer, frames, rerender, find } = await renderScene();
    const robot = find<Group>('robot 2');
    const shockwave = find<Mesh>('landing shockwave');

    await rerender({ robots: [{ ...me, x: 2, y: 1, fx: 'dropping' }] });
    await frames(1, 0.05);
    expect(robot.position.x).toBeCloseTo(0); // it does not glide in: it arrives above its tile
    expect(robot.position.y).toBeGreaterThan(5);
    expect(shockwave.visible).toBe(false);

    await frames(6, 0.1); // landed
    expect(robot.position.y).toBeLessThan(0.4);
    expect(shockwave.visible).toBe(true);

    await rerender({ robots: [{ ...me, x: 2, y: 1 }] });
    await frames(2, 0.1);
    expect(robot.visible).toBe(true);
    expect(robot.scale.x).toBeCloseTo(1.3);
    expect(robot.position.y).toBeCloseTo(0.12);
    expect(shockwave.visible).toBe(false);
    await renderer.unmount();
  });

  it('just hides, or shows, the robot when the player asks for less motion', async () => {
    const { renderer, frames, rerender, find } = await renderScene({ still: true });
    const robot = find<Group>('robot 2');

    await rerender({ still: true, robots: [{ ...me, fx: 'falling' }] });
    await frames(1);
    expect(robot.visible).toBe(false);

    await rerender({ still: true, robots: [{ ...me, fx: 'dropping' }] });
    await frames(1);
    expect(robot.visible).toBe(true);
    expect(robot.position.y).toBeCloseTo(0.12);
    await renderer.unmount();
  });

  it("draws a board laser's beam in red", async () => {
    const { renderer, find } = await renderScene({ board: course, robots: [], beams: [beam], beamKey: 'r1' });
    const core = find<Group>('laser beam south').children[0].children[0] as Mesh;

    const emissive = (core.material as MeshStandardMaterial).emissive;
    expect(emissive.r).toBeGreaterThan(emissive.g);
    expect(emissive.r).toBeGreaterThan(emissive.b);
    await renderer.unmount();
  });

  it('measures robot beams from the robot and board beams from the emitter', () => {
    const boardL = { x: 1, y: 0, direction: 'SOUTH' as const, endX: 1, endY: 2, beams: 1, hitPlayerId: 'me' };
    const robotBeam = { ...boardL, shooterPlayerId: 'p1' };

    expect(firedByRobot(robotBeam)).toBe(true);
    expect(firedByRobot(boardL)).toBe(false);
    expect(beamLength(boardL)).toBeCloseTo(0.225 + 2);
    expect(beamLength(robotBeam)).toBeCloseTo(2 - 0.3);
    expect(beamLength({ ...robotBeam, hitPlayerId: null })).toBeCloseTo(2.5 - 0.3);
  });
});
