import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, type Ref, type RefObject } from 'react';
import { BoxGeometry, CylinderGeometry, Matrix4, MeshStandardMaterial, Vector3, type Group, type InstancedMesh } from 'three';
import { PLATE_RIM, TILE_FLOOR, tileCenter, type Board3DData, type BoardTile3D } from '../../../data/board3d';
import { beltInputsByTile, beltKey, type BeltInputs } from '../../../data/conveyorBelts';
import type { AvatarId, Direction } from '../../../types/Board';
import type { LaserBeamDto, ResolutionPhase } from '../../../types/GameStateDto';
import { CameraRig, type CameraHandle, type ZoomRange } from './CameraRig';
import { RobotModel } from './RobotModel.tsx';
import { box, FLOOR_TOP, glow, HAZARD, SceneSettingsContext, shared, steelTexture, surface } from './sceneKit';
import {
  Antenna,
  BeltDriver,
  Checkpoint,
  type CheckpointProgress,
  Conveyor,
  Gear,
  Pit,
  PushPanel,
  SpawnPad,
  Walls,
  RebootToken,
  LaserEmitter,
} from './TileFeatures.tsx';
import { LaserBeamFx, StaticLaserBeamFx } from './LaserBeamFx.tsx';
import { beamColor } from '../../../data/laserBeams';
import { staticLaserPaths } from '../../../data/laserPaths.ts';

export interface SceneRobot {
  playerId: string;
  x: number;
  y: number;
  direction: Direction;
  avatarId: AvatarId;
  hue?: number;
  isCurrentPlayer?: boolean;
  celebrating?: boolean;
  fx?: 'falling' | 'dropping';
}

interface BoardSceneProps {
  board: Board3DData;
  robots: SceneRobot[];
  phase?: ResolutionPhase;
  /** The board lasers firing right now; shown as beams, one per laser. */
  beams?: LaserBeamDto[];
  /** Changes with every register, so a laser that fires again fires visibly again. */
  beamKey?: string;
  still?: boolean;
  camera?: Ref<CameraHandle>;
  keyTarget?: HTMLElement | null;
  onZoomRange?: (range: ZoomRange) => void;
  /** Overlay elements, by player, that should hover over each robot. */
  labels?: RefObject<Map<string, HTMLElement>>;
  /** Called once every shader the board needs has been compiled. */
  onReady?: () => void;
  /** The checkpoint the player must reach next; it is lit up and the others dimmed. */
  nextCheckpoint?: number;
  /** Called after the first frame is drawn. */
  onFirstFrame?: () => void;
  /** False holds the opening camera further out until the board is revealed. */
  settle?: boolean;
  cameraTilt?: number;
  cameraAzimuth?: number;
  interactive?: boolean;
}

const tileGeometry = () =>
  shared('tile', () => new BoxGeometry(TILE_FLOOR, FLOOR_TOP, TILE_FLOOR).translate(0, FLOOR_TOP / 2, 0));

/** Game boards in bright steel; the start board a shade darker, as on the flat board's dock. */
const floorMaterial = (start: boolean) =>
  shared(
    `floor ${start}`,
    () =>
      new MeshStandardMaterial({
        map: steelTexture(),
        color: start ? '#8e98a3' : '#d3d9df',
        metalness: 0.25,
        roughness: 0.55,
      }),
  );

export function BoardScene({
  board,
  robots,
  phase,
  beams,
  beamKey,
  still = false,
  camera,
  keyTarget,
  onZoomRange,
  labels,
  onReady,
  nextCheckpoint,
  onFirstFrame,
  settle,
  cameraTilt,
  cameraAzimuth,
  interactive,
}: BoardSceneProps) {
  const settings = useMemo(() => ({ still, phase }), [still, phase]);
  const staticBeams = useMemo(() => staticLaserPaths(board), [board]);
  const belts = useMemo(() => beltInputsByTile(board.tiles), [board]);
  const robotGroups = useRef(new Map<string, Group>());

  return (
    <SceneSettingsContext.Provider value={settings}>
      <Lighting board={board} />
      <Plate board={board} />
      <Floors board={board} />
      {staticBeams.map((beam) => (
        <StaticLaserBeamFx key={`${beam.x},${beam.y}`} beam={beam} board={board} />
      ))}
      {board.tiles.filter(hasFeatures).map((tile) => (
        <Tile3D
          key={`${tile.x},${tile.y}`}
          tile={tile}
          position={tileCenter(tile.x, tile.y, board)}
          belt={belts.get(beltKey(tile.x, tile.y))}
          nextCheckpoint={nextCheckpoint}
        />
      ))}
      {robots.map((robot) => (
        <RobotModel
          key={robot.playerId}
          avatarId={robot.avatarId}
          direction={robot.direction}
          position={tileCenter(robot.x, robot.y, board)}
          isCurrentPlayer={robot.isCurrentPlayer}
          celebrating={robot.celebrating}
          fx={robot.fx}
          onMount={(group) => {
            if (group) robotGroups.current.set(robot.playerId, group);
            else robotGroups.current.delete(robot.playerId);
          }}
        />
      ))}
      {beams?.map((beam) => (
        <LaserBeamFx
          key={`${beamKey}/${beam.shooterPlayerId ?? 'board'}/${beam.x},${beam.y}`}
          beam={beam}
          board={board}
          color={beamColor(robots.find((robot) => robot.playerId === beam.shooterPlayerId)?.hue)}
        />
      ))}
      <BeltDriver />
      <CameraRig
        board={board}
        handle={camera}
        keyTarget={keyTarget}
        onZoomRange={onZoomRange}
        settle={settle}
        tilt={cameraTilt}
        azimuth={cameraAzimuth}
        interactive={interactive}
      />
      {labels && <LabelTracker robots={robotGroups} labels={labels} />}
      {onReady && <Warmup onReady={onReady} />}
      {onFirstFrame && <FirstFrame onFirstFrame={onFirstFrame} />}
    </SceneSettingsContext.Provider>
  );
}

function Lighting({ board }: { board: Board3DData }) {
  const reach = Math.max(board.width, board.height) / 2 + 2;
  return (
    <>
      <hemisphereLight args={['#e4ecff', '#2a2116', 1.3]} />
      <directionalLight
        castShadow
        position={[-reach * 0.6, reach * 1.6, reach * 0.9]}
        intensity={2.8}
        color="#fff1da"
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-reach}
        shadow-camera-right={reach}
        shadow-camera-top={reach}
        shadow-camera-bottom={-reach}
        shadow-camera-far={reach * 5}
      />
      {/* A warm hazard-lamp rim from behind the board picks out edges and walls. */}
      <directionalLight position={[reach * 0.7, reach * 0.5, -reach]} intensity={0.9} color="#ffcf6a" />
    </>
  );
}

/** The bolted steel plate the board sits on, with hazard brackets at its corners. */
function Plate({ board }: { board: Board3DData }) {
  const width = board.width + PLATE_RIM * 2;
  const depth = board.height + PLATE_RIM * 2;
  const corners = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const;
  return (
    <group name="plate">
      <mesh
        position-y={-0.2}
        geometry={box(width, 0.4, depth)}
        material={surface('#1c232b', 0.4, 0.45)}
        receiveShadow
        castShadow
      />
      {corners.map(([sx, sz]) => (
        <group key={`${sx},${sz}`} position={[(sx * width) / 2, 0.01, (sz * depth) / 2]}>
          <mesh
            position={[(-sx * 0.55) / 2, 0, (-sz * 0.05) / 2]}
            geometry={box(0.55, 0.03, 0.05)}
            material={glow(HAZARD, 0.8)}
          />
          <mesh
            position={[(-sx * 0.05) / 2, 0, (-sz * 0.55) / 2]}
            geometry={box(0.05, 0.03, 0.55)}
            material={glow(HAZARD, 0.8)}
          />
          <mesh
            position={[-sx * 0.3, 0.015, -sz * 0.3]}
            geometry={shared('bolt', () => new CylinderGeometry(0.07, 0.07, 0.04, 12))}
            material={surface('#b9c0c7', 0.5, 0.3)}
            castShadow
          />
        </group>
      ))}
    </group>
  );
}

/** Plain floor is drawn by Floors; only tiles with something on them need their own models. */
const hasFeatures = (tile: BoardTile3D) =>
  Boolean(
    tile.hasPit ||
    tile.isSpawnPoint ||
    tile.gear ||
    tile.conveyor ||
    tile.checkpointNumber !== undefined ||
    tile.hasAntenna ||
    tile.pushPanel ||
    tile.rebootToken ||
    tile.laser ||
    tile.walls,
  );

/** Checkpoints count only in order, so the one to reach next stands out from the rest. */
function checkpointProgress(num: number, next?: number): CheckpointProgress | undefined {
  if (next === undefined) return undefined;
  if (num === next) return 'next';
  return num < next ? 'reached' : 'later';
}

const placement = new Matrix4();

/** Every floor plate of a kind in a single draw: hundreds of separate tiles made the board slow to show. */
function Floors({ board }: { board: Board3DData }) {
  const solid = board.tiles.filter((tile) => !tile.hasPit);
  return (
    <>
      {[false, true].map((start) => (
        <FloorPlates
          key={String(start)}
          board={board}
          start={start}
          tiles={solid.filter((tile) => Boolean(tile.onStartBoard) === start)}
        />
      ))}
    </>
  );
}

function FloorPlates({ board, start, tiles }: { board: Board3DData; start: boolean; tiles: BoardTile3D[] }) {
  const plates = useRef<InstancedMesh>(null!);
  useLayoutEffect(() => {
    tiles.forEach((tile, index) => {
      const [x, z] = tileCenter(tile.x, tile.y, board);
      plates.current.setMatrixAt(index, placement.makeTranslation(x, 0, z));
    });
    plates.current.instanceMatrix.needsUpdate = true;
    plates.current.computeBoundingSphere();
  }, [board, tiles]);
  return (
    <instancedMesh
      key={tiles.length}
      ref={plates}
      name={start ? 'start floor' : 'game floor'}
      args={[tileGeometry(), floorMaterial(start), tiles.length]}
      receiveShadow
    />
  );
}

function Tile3D({
  tile,
  position: [x, z],
  belt,
  nextCheckpoint,
}: {
  tile: BoardTile3D;
  position: [number, number];
  belt?: BeltInputs;
  nextCheckpoint?: number;
}) {
  return (
    <group position={[x, 0, z]}>
      {tile.hasPit && <Pit />}
      {tile.isSpawnPoint && <SpawnPad />}
      {tile.gear && <Gear rotation={tile.gear} />}
      {tile.conveyor && <Conveyor {...tile.conveyor} inputs={belt} />}
      {tile.checkpointNumber !== undefined && (
        <Checkpoint num={tile.checkpointNumber} progress={checkpointProgress(tile.checkpointNumber, nextCheckpoint)} />
      )}
      {tile.hasAntenna && <Antenna />}
      {tile.pushPanel && <PushPanel {...tile.pushPanel} />}
      {tile.rebootToken && <RebootToken {...tile.rebootToken} />}
      {tile.laser && <LaserEmitter {...tile.laser} />}
      {tile.walls && <Walls walls={tile.walls} />}
    </group>
  );
}

/**
 * Compiles the board's shaders without blocking the page, where the browser can do that in parallel.
 * Compiling them on the first frame instead froze the screen for seconds on some machines.
 */
function Warmup({ onReady }: { onReady: () => void }) {
  const get = useThree((state) => state.get);
  useEffect(() => {
    let mounted = true;
    const { gl, scene, camera } = get();
    void gl.compileAsync(scene, camera).then(() => {
      if (mounted) onReady();
    });
    return () => {
      mounted = false;
    };
  }, [get, onReady]);
  return null;
}

function FirstFrame({ onFirstFrame }: { onFirstFrame: () => void }) {
  const drawn = useRef(false);
  useFrame(() => {
    if (drawn.current) return;
    drawn.current = true;
    onFirstFrame();
  });
  return null;
}

const LABEL_POINT = new Vector3();

/** Keeps each robot's overlay (its name for screen readers, played card and "you" badge) over the robot. */
function LabelTracker({
  robots,
  labels,
}: {
  robots: RefObject<Map<string, Group>>;
  labels: RefObject<Map<string, HTMLElement>>;
}) {
  useFrame(({ camera, size }) => {
    const point = LABEL_POINT;
    for (const [playerId, group] of robots.current) {
      const label = labels.current.get(playerId);
      if (!label) continue;
      point.copy(group.position);
      // Just above the robot's head.
      point.y += 0.92;
      point.project(camera);
      label.style.transform = `translate(${((point.x + 1) / 2) * size.width}px, ${((1 - point.y) / 2) * size.height}px)`;
    }
  });
  return null;
}
