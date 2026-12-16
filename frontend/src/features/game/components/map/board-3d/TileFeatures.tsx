import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import {
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  FrontSide,
  ExtrudeGeometry,
  MeshStandardMaterial,
  Path,
  PlaneGeometry,
  RingGeometry,
  Shape,
  SphereGeometry,
  SpriteMaterial,
  type Group,
  type Side,
  type Mesh,
} from 'three';
import type { Direction, TileData, WallConfig } from '../../../types/Board';
import { directionYaw, TILE_FLOOR } from '../../../data/board3d';
import { beltArms, beltArrowPath, beltRails, SOLID_BAND } from '../../../data/conveyorArt';
import { BELT_SHAPE_NAME, beltShape, type BeltInputs } from '../../../data/conveyorBelts';
import {
  beltArrowMaterial,
  beltFlow,
  beltMaterial,
  beltShapeMaterial,
  box,
  FLOOR_TOP,
  LASER_HEIGHT,
  LASER_MUZZLE_Z,
  laserBarrelOffsets,
  glow,
  HAZARD,
  hazardStripes,
  labelTexture,
  paintedTexture,
  shapedBeltMaterials,
  shared,
  surface,
  useSceneSettings,
} from './sceneKit';

const EDGES: [keyof WallConfig, Direction][] = [
  ['north', 'NORTH'],
  ['east', 'EAST'],
  ['south', 'SOUTH'],
  ['west', 'WEST'],
];

const flat = (key: string, create: () => PlaneGeometry | RingGeometry | CircleGeometry) =>
  shared(key, () => create().rotateX(-Math.PI / 2));

const hazardSurface = () =>
  shared('hazard surface', () => new MeshStandardMaterial({ map: hazardStripes(), metalness: 0.1, roughness: 0.6 }));

/** A square hole in the floor, ringed with hazard stripes. */
export function Pit() {
  return (
    <group name="pit">
      <mesh
        position-y={0.004}
        geometry={flat('pit floor', () => new PlaneGeometry(0.94, 0.94))}
        material={surface('#020304', 0, 1)}
      />
      {[0, 1, 2, 3].map((side) => (
        <group key={side} rotation-y={(side * Math.PI) / 2}>
          <mesh
            position={[0, 0.06, -0.45]}
            geometry={box(0.94, 0.12, 0.04)}
            material={hazardSurface()}
            castShadow
            receiveShadow
          />
        </group>
      ))}
    </group>
  );
}

/** Runs the belts: chevrons creep along, and the belts that are moving robots glow. */
export function BeltDriver() {
  const { still, phase } = useSceneSettings();
  useFrame((_, delta) => {
    for (const express of [false, true]) {
      const material = beltMaterial(express);
      const active = phase === 'BELT' || (express && phase === 'EXPRESS_BELT');
      const speed = (express ? 0.5 : 0.25) * (active ? 3 : 1);
      if (!still && material.map) material.map.offset.y = (material.map.offset.y - delta * speed) % 1;
      // The arrows of turning and joining belts travel at the same speed as the creeping chevrons.
      const kind = express ? 'express' : 'regular';
      if (!still) beltFlow[kind] = (beltFlow[kind] + delta * speed) % 1;
      material.emissiveIntensity = active ? 1.4 : 0.35;
      beltArrowMaterial(express).emissiveIntensity = material.emissiveIntensity;
      for (const shaped of shapedBeltMaterials(express)) shaped.emissiveIntensity = material.emissiveIntensity;
    }
  });
  return null;
}

type ConveyorProps = NonNullable<TileData['conveyor']> & {
  /** Which neighbouring belts feed this one, so a belt that turns can be drawn as a corner. */
  inputs?: BeltInputs;
};

/** How far, out of 100, the arrow of a merging belt runs in before it fades out. */
const MERGE_REACH = 42;

/** Drawn after the surface of the belt piece, which keeps the default order of 0. */
const ARROW_ORDER = 1;

/** The arrows of a belt piece, sliding in from every belt that feeds it, round the bend and out at the exit. */
function BeltArrows({ express, inputs }: { express: boolean; inputs: BeltInputs }) {
  const { still } = useSceneSettings();
  const arrows = useRef<(Mesh | null)[]>([]);
  const arms = beltArms(inputs);
  const paths = (['back', 'left', 'right'] as const)
    .filter((arm) => arms[arm])
    .map((arm, index) => beltArrowPath(arm, index === 0));
  // A bit fewer than the straight belts have (two and four), as arrows crowd on the inside of a bend. A belt that
  // merges into the first one carries a single small arrow that fades out before it crosses the main flow.
  const counts = paths.map((_, index) => (index > 0 ? 1 : express ? 3 : 2));
  const firstArrow = counts.map((_, index) => counts.slice(0, index).reduce((sum, count) => sum + count, 0));
  const unit = TILE_FLOOR / 100;
  const kind = express ? 'express' : 'regular';

  useFrame(() => {
    paths.forEach((path, pathIndex) => {
      const merging = pathIndex > 0;
      const reach = merging ? Math.min(path.length, MERGE_REACH) : path.length;
      for (let index = 0; index < counts[pathIndex]; index++) {
        const mesh = arrows.current[firstArrow[pathIndex] + index];
        if (!mesh) continue;
        const phase = index / counts[pathIndex] + (still ? 0 : beltFlow[kind]);
        const along = (((phase % 1) + 1) % 1) * reach;
        const spot = path.at(along);
        mesh.position.set((spot.x - 50) * unit, FLOOR_TOP + 0.022, (spot.y - 50) * unit);
        mesh.rotation.y = spot.yaw;
        // Fade in and out at the very start and end so an arrow never jumps in or out.
        const fade = Math.min(1, along / 5, (reach - along) / (merging ? 20 : 5));
        mesh.scale.setScalar(fade * (merging ? 0.6 : 1));
      }
    });
  });

  return (
    <>
      {paths.flatMap((_path, pathIndex) =>
        Array.from({ length: counts[pathIndex] }, (_, index) => (
          <mesh
            key={`${pathIndex}-${index}`}
            ref={(mesh) => {
              arrows.current[firstArrow[pathIndex] + index] = mesh;
            }}
            geometry={flat('belt arrow', () => new PlaneGeometry(TILE_FLOOR, TILE_FLOOR))}
            material={beltArrowMaterial(express)}
            // Both are see-through, which the renderer sorts by distance: draw the arrows after the surface under them.
            renderOrder={ARROW_ORDER}
          />
        )),
      )}
    </>
  );
}

/** A belt that bends round a corner or has other belts joining it, with rails wherever no belt comes in or goes out. */
function ShapedConveyor({
  direction,
  express,
  inputs,
  shape,
}: {
  direction: Direction;
  express: boolean;
  inputs: BeltInputs;
  shape: 'turn' | 'join';
}) {
  const unit = TILE_FLOOR / 100;
  return (
    <group
      name={`${express ? 'express' : 'regular'} ${BELT_SHAPE_NAME[shape]} conveyor ${direction.toLowerCase()}`}
      rotation-y={directionYaw(direction)}
    >
      <mesh
        position-y={FLOOR_TOP + 0.012}
        geometry={flat('belt square', () => new PlaneGeometry(TILE_FLOOR, TILE_FLOOR))}
        material={beltShapeMaterial(express, inputs)}
        receiveShadow
      />
      <BeltArrows express={express} inputs={inputs} />
      {beltRails(inputs, SOLID_BAND).map((rail) => (
        <mesh
          key={`${rail.x},${rail.y}`}
          position={[
            (rail.x + rail.width / 2) * unit - TILE_FLOOR / 2,
            FLOOR_TOP + 0.03,
            (rail.y + rail.height / 2) * unit - TILE_FLOOR / 2,
          ]}
          geometry={box(rail.width * unit, 0.06, rail.height * unit)}
          material={express ? surface('#2f8fd8', 0.3, 0.4) : surface('#c99a1e', 0.3, 0.4)}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  );
}

export function Conveyor({ direction, isExpress, inputs }: ConveyorProps) {
  const shape = beltShape(inputs);
  if (inputs && shape !== 'straight') {
    return <ShapedConveyor direction={direction} express={Boolean(isExpress)} inputs={inputs} shape={shape} />;
  }
  return (
    <group name={`${isExpress ? 'express' : 'regular'} conveyor ${direction.toLowerCase()}`} rotation-y={directionYaw(direction)}>
      <mesh
        position-y={FLOOR_TOP + 0.012}
        geometry={flat('belt', () => new PlaneGeometry(0.7, 0.94))}
        material={beltMaterial(Boolean(isExpress))}
        receiveShadow
      />
      {[-0.41, 0.41].map((x) => (
        <mesh
          key={x}
          position={[x, FLOOR_TOP + 0.03, 0]}
          geometry={box(0.1, 0.06, 0.94)}
          material={isExpress ? surface('#2f8fd8', 0.3, 0.4) : surface('#c99a1e', 0.3, 0.4)}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  );
}

function gearGeometry() {
  const teeth = 12;
  const shape = new Shape();
  for (let i = 0; i < teeth * 4; i++) {
    const angle = (i / (teeth * 4)) * Math.PI * 2;
    const radius = i % 4 < 2 ? 0.42 : 0.35;
    const point: [number, number] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
    if (i === 0) shape.moveTo(...point);
    else shape.lineTo(...point);
  }
  const hole = new Path();
  hole.absarc(0, 0, 0.1, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const geometry = new ExtrudeGeometry(shape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 1,
  });
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

/** Arrows round the gear's face: green when it turns right, red when it turns left. */
function gearFace(clockwise: boolean) {
  return shared(
    `gear face ${clockwise}`,
    () =>
      new MeshStandardMaterial({
        map: paintedTexture(`gear-${clockwise}`, 128, 128, (context) => {
          context.strokeStyle = clockwise ? '#5fd35a' : '#ef5350';
          context.fillStyle = context.strokeStyle;
          context.lineWidth = 12;
          for (let i = 0; i < 3; i++) {
            const start = (i * Math.PI * 2) / 3 + 0.25;
            const end = start + 1.45;
            context.beginPath();
            context.arc(64, 64, 44, start, end, !clockwise);
            context.stroke();
            const tip = clockwise ? end + 0.18 : start - 0.18;
            const back = clockwise ? end - 0.12 : start + 0.12;
            context.beginPath();
            context.moveTo(64 + Math.cos(tip) * 44, 64 + Math.sin(tip) * 44);
            context.lineTo(64 + Math.cos(back) * 30, 64 + Math.sin(back) * 30);
            context.lineTo(64 + Math.cos(back) * 58, 64 + Math.sin(back) * 58);
            context.closePath();
            context.fill();
          }
        }),
        transparent: true,
        emissive: clockwise ? '#2c7a2a' : '#7a1f1d',
        emissiveIntensity: 0.6,
        roughness: 0.5,
      }),
  );
}

export function Gear({ rotation }: { rotation: NonNullable<TileData['gear']> }) {
  const clockwise = rotation === 'CLOCKWISE';
  const spinner = useRef<Group>(null);
  const { still } = useSceneSettings();
  useFrame((_, delta) => {
    // Seen from above, a clockwise turn is a negative turn about the upward axis.
    if (!still) spinner.current!.rotation.y += (clockwise ? -0.6 : 0.6) * delta;
  });
  return (
    <group name={`gear turning ${clockwise ? 'right' : 'left'}`} position-y={FLOOR_TOP}>
      <group ref={spinner}>
        <mesh geometry={shared('gear', gearGeometry)} material={surface('#b4bcc5', 0.45, 0.35)} castShadow receiveShadow />
        <mesh position-y={0.092} geometry={flat('gear face', () => new CircleGeometry(0.3, 40))} material={gearFace(clockwise)} />
      </group>
    </group>
  );
}

/** Raised barriers along the blocked edges of a tile, capped with hazard stripes. */
export function Walls({ walls }: { walls: WallConfig }) {
  return (
    <group name="walls">
      {EDGES.filter(([edge]) => walls[edge]).map(([edge, direction]) => (
        <group key={edge} name={`wall ${edge}`} rotation-y={directionYaw(direction)}>
          <mesh
            position={[0, FLOOR_TOP + 0.19, -0.47]}
            geometry={box(1, 0.38, 0.07)}
            material={surface('#5d6670', 0.4, 0.42)}
            castShadow
            receiveShadow
          />
          <mesh position={[0, FLOOR_TOP + 0.39, -0.47]} geometry={box(1, 0.03, 0.08)} material={hazardSurface()} castShadow />
        </group>
      ))}
    </group>
  );
}

/** A number printed on a card, shared by every sign that shows the same text. */
function signMaterial(text: string, background: string, ink: string, side: Side = FrontSide, faded = false) {
  return shared(
    `sign ${text} ${background} ${faded}`,
    () =>
      new MeshStandardMaterial({
        map: labelTexture(text, background, ink),
        side,
        // A faded sign is darkened rather than greyed, so its number still reads.
        color: faded ? '#a3a7ad' : '#ffffff',
        emissive: HAZARD,
        emissiveIntensity: faded ? 0 : 0.2,
        roughness: 0.6,
      }),
  );
}

function pushRegisterMaterial(registers: string) {
  const key = `push registers ${registers}`;
  return shared(key, () => {
    const map = paintedTexture(key, 256, 72, (context) => {
      context.fillStyle = '#15171b';
      context.fillRect(0, 0, 256, 72);
      context.fillStyle = HAZARD;
      context.font = '900 40px system-ui, sans-serif';
      context.textAlign = 'left';
      context.textBaseline = 'middle';
      context.letterSpacing = '12px';
      const { actualBoundingBoxLeft, actualBoundingBoxRight } = context.measureText(registers);
      const x = 128 + (actualBoundingBoxLeft - actualBoundingBoxRight) / 2;
      context.fillText(registers, x, 36);
    });
    return new SpriteMaterial({ map, toneMapped: false });
  });
}

/** A piston mounted opposite its push direction, with its active registers floating above it. */
export function PushPanel({ direction, activeRegisters }: NonNullable<TileData['pushPanel']>) {
  const piston = useRef<Group>(null);
  const { still, phase } = useSceneSettings();
  const registers = activeRegisters.join(' ');
  useFrame(({ clock }) => {
    const reach = phase === 'PUSH_PANEL' && !still ? 0.1 + Math.abs(Math.sin(clock.elapsedTime * 6)) * 0.12 : 0.1;
    piston.current!.position.z = -0.47 + reach;
  });
  // Mounted on the edge opposite the push, so a panel pushing south hangs on the north edge.
  return (
    <group name={`push panel ${direction.toLowerCase()}`} rotation-y={directionYaw(direction) + Math.PI}>
      <mesh
        position={[0, FLOOR_TOP + 0.15, -0.47]}
        geometry={box(0.8, 0.3, 0.07)}
        material={surface('#3c434b', 0.4, 0.45)}
        castShadow
        receiveShadow
      />
      <group ref={piston} position={[0, FLOOR_TOP + 0.15, -0.37]} rotation-y={Math.PI}>
        <mesh geometry={box(0.6, 0.22, 0.06)} material={surface(HAZARD, 0.2, 0.45)} castShadow />
      </group>
      <sprite
        name={`push panel registers ${registers}`}
        position={[0, FLOOR_TOP + 0.48, -0.37]}
        scale={[0.64, 0.18, 1]}
        material={pushRegisterMaterial(registers)}
      />
    </group>
  );
}

/** Where a checkpoint stands in the player's race: the one to reach next, one already reached, or one for later. */
export type CheckpointProgress = 'next' | 'reached' | 'later';

const RING: Record<CheckpointProgress | 'plain', [string, number]> = {
  plain: [HAZARD, 0.9],
  next: [HAZARD, 1.8],
  reached: ['#5fd35a', 0.5],
  later: ['#8a7533', 0.15],
};

/**
 * A numbered flag on a lit plinth in the corner, so a robot can still park on the tile.
 * The flag to reach next sends up a beam of light; the others are dimmed.
 */
export function Checkpoint({ num, progress }: { num: number; progress?: CheckpointProgress }) {
  const flag = useRef<Group>(null);
  const beam = useRef<Mesh>(null);
  const { still } = useSceneSettings();
  const [ringColor, ringGlow] = RING[progress ?? 'plain'];
  useFrame(({ clock }) => {
    if (still) return;
    flag.current!.rotation.y = Math.sin(clock.elapsedTime * 1.6 + num) * 0.25;
    if (beam.current) (beam.current.material as MeshStandardMaterial).opacity = 0.14 + Math.sin(clock.elapsedTime * 2.5) * 0.06;
  });
  return (
    <group name={`checkpoint ${num}${progress ? ` ${progress}` : ''}`} position-y={FLOOR_TOP}>
      <mesh
        position-y={0.012}
        geometry={flat('checkpoint ring', () => new RingGeometry(0.32, 0.4, 40))}
        material={glow(ringColor, ringGlow)}
      />
      {progress === 'next' && (
        <mesh ref={beam} name="next checkpoint beam" position-y={1.1}>
          <cylinderGeometry args={[0.36, 0.4, 2.2, 32, 1, true]} />
          <meshStandardMaterial
            color={HAZARD}
            emissive={HAZARD}
            emissiveIntensity={1.2}
            transparent
            opacity={0.14}
            depthWrite={false}
            side={DoubleSide}
          />
        </mesh>
      )}
      <group position={[0.3, 0, -0.3]}>
        <mesh
          position-y={0.03}
          geometry={shared('flag foot', () => new CylinderGeometry(0.09, 0.11, 0.06, 20))}
          material={surface('#2a3038', 0.5, 0.4)}
          castShadow
          receiveShadow
        />
        <mesh
          position-y={0.5}
          geometry={shared('flag pole', () => new CylinderGeometry(0.022, 0.022, 0.94, 10))}
          material={surface('#d5dbe1', 0.5, 0.3)}
          castShadow
        />
        <group ref={flag} position-y={0.8}>
          <mesh
            position-x={-0.23}
            geometry={shared('flag', () => new PlaneGeometry(0.44, 0.32))}
            material={signMaterial(String(num), HAZARD, '#101216', DoubleSide, progress === 'reached' || progress === 'later')}
            castShadow
          />
        </group>
      </group>
    </group>
  );
}

/** A starting bay: a cool ring the robots set off from. */
export function SpawnPad() {
  return (
    <group name="spawn point" position-y={FLOOR_TOP + 0.008}>
      <mesh geometry={flat('spawn ring', () => new RingGeometry(0.28, 0.36, 6))} material={glow('#5fd3ff', 0.8)} />
      <mesh geometry={flat('spawn floor', () => new CircleGeometry(0.28, 6))} material={surface('#0e2a36', 0.3, 0.5)} />
    </group>
  );
}

/** The priority antenna: a mast with a dish and a blinking beacon. */
export function Antenna() {
  const beacon = useRef<MeshStandardMaterial>(null);
  const { still } = useSceneSettings();
  useFrame(({ clock }) => {
    beacon.current!.emissiveIntensity = still ? 2 : 1 + Math.round((Math.sin(clock.elapsedTime * 4) + 1) / 2) * 2;
  });
  return (
    <group name="antenna" position-y={FLOOR_TOP}>
      <mesh
        position-y={0.05}
        geometry={shared('antenna base', () => new CylinderGeometry(0.3, 0.34, 0.1, 24))}
        material={surface('#1f6f4e', 0.3, 0.45)}
        castShadow
        receiveShadow
      />
      <mesh
        position-y={0.42}
        geometry={shared('antenna mast', () => new ConeGeometry(0.07, 0.7, 12))}
        material={surface('#c9d1d9', 0.5, 0.3)}
        castShadow
      />
      <mesh
        position={[0.05, 0.5, 0]}
        rotation-z={-0.6}
        geometry={shared('antenna dish', () => new SphereGeometry(0.16, 20, 10, 0, Math.PI * 2, 0, Math.PI / 3))}
        material={shared(
          'antenna dish surface',
          () => new MeshStandardMaterial({ color: '#e8edf2', roughness: 0.35, side: DoubleSide }),
        )}
        castShadow
      />
      <mesh position-y={0.8} geometry={shared('beacon', () => new SphereGeometry(0.045, 12, 8))}>
        {/* Its own material, as it blinks on its own. */}
        <meshStandardMaterial ref={beacon} color="#ff4d4d" emissive="#ff3030" emissiveIntensity={2} />
      </mesh>
    </group>
  );
}

/** A rounded square flat on the floor, pointing along +y of its shape (north once laid down). */
function roundedSquare(size: number, radius: number, depth: number) {
  const half = size / 2;
  const shape = new Shape();
  shape.moveTo(-half + radius, -half);
  shape.lineTo(half - radius, -half);
  shape.quadraticCurveTo(half, -half, half, -half + radius);
  shape.lineTo(half, half - radius);
  shape.quadraticCurveTo(half, half, half - radius, half);
  shape.lineTo(-half + radius, half);
  shape.quadraticCurveTo(-half, half, -half, half - radius);
  shape.lineTo(-half, -half + radius);
  shape.quadraticCurveTo(-half, -half, -half + radius, -half);
  return new ExtrudeGeometry(shape, { depth, bevelEnabled: false }).rotateX(-Math.PI / 2);
}

/** The token's droplet: a round belly and a point on the side the arrow points. */
function dropletGeometry(scale: number, depth: number) {
  const [radius, centre, tip] = [0.3 * scale, -0.04 * scale, 0.42 * scale];
  const shape = new Shape();
  shape.moveTo(0, tip);
  shape.bezierCurveTo(0.1 * scale, 0.28 * scale, radius, 0.14 * scale, radius, centre);
  shape.absarc(0, centre, radius, 0, Math.PI, true); // round the bottom, right to left
  shape.bezierCurveTo(-radius, 0.14 * scale, -0.1 * scale, 0.28 * scale, 0, tip);
  return new ExtrudeGeometry(shape, { depth, bevelEnabled: false }).rotateX(-Math.PI / 2);
}

/** The arrow in the middle of the token, pointing the way an occupant of the token is pushed. */
function tokenArrowGeometry() {
  const shape = new Shape();
  shape.moveTo(-0.045, -0.08);
  shape.lineTo(0.045, -0.08);
  shape.lineTo(0.045, 0.13);
  shape.lineTo(0.125, 0.13);
  shape.lineTo(0, 0.3);
  shape.lineTo(-0.125, 0.13);
  shape.lineTo(-0.045, 0.13);
  return new ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false }).rotateX(-Math.PI / 2);
}

// The power ring around the arrow: open where the arrow comes out, solid round the back and dashed up the right
// side, as on the token's picture. Angles in degrees, counter-clockwise from east.
const RING_ARCS: [number, number][] = [
  [100, 250],
  [-4, 14],
  [20, 11],
  [37, 8],
];

/**
 * A reboot token: a green rounded tile with a droplet, a power ring and an arrow. It is part of the map,
 * so it can lie on any tile of a start or game board. Robots that fall land on it.
 */
export function RebootToken({ direction }: NonNullable<TileData['rebootToken']>) {
  const green = surface('#3f8d24', 0.1, 0.8);
  return (
    <group name={`reboot token ${direction.toLowerCase()}`} rotation-y={directionYaw(direction)}>
      <mesh
        position-y={FLOOR_TOP}
        geometry={shared('reboot token plate', () => roundedSquare(0.86, 0.14, 0.012))}
        material={green}
        receiveShadow
      />
      <mesh
        position-y={FLOOR_TOP + 0.012}
        geometry={shared('reboot token droplet', () => dropletGeometry(1.18, 0.012))}
        material={surface('#2c6a17', 0.1, 0.7)}
      />
      <mesh
        position-y={FLOOR_TOP + 0.024}
        geometry={shared('reboot token droplet inner', () => dropletGeometry(1.04, 0.008))}
        material={surface('#58b02f', 0.1, 0.7)}
      />
      {RING_ARCS.map(([start, length]) => (
        <mesh
          key={start}
          position={[0, FLOOR_TOP + 0.034, 0.02]}
          geometry={shared(`reboot token ring ${start} ${length}`, () =>
            new RingGeometry(0.17, 0.23, 24, 1, (start * Math.PI) / 180, (length * Math.PI) / 180).rotateX(-Math.PI / 2),
          )}
          material={glow('#f4f8ee', 0.35)}
        />
      ))}
      <mesh
        position-y={FLOOR_TOP + 0.036}
        geometry={shared('reboot token arrow', tokenArrowGeometry)}
        material={glow('#ffffff', 0.5)}
      />
    </group>
  );
}

const LENS_RED = '#ff3b30';

/**
 * A board laser: a housing bolted to the back edge of its tile with one barrel per beam, firing along
 * `direction`. The beam itself (LaserBeamFx) only shows while the replay fires it.
 */
export function LaserEmitter({ direction, beams }: NonNullable<TileData['laser']>) {
  const lens = useRef<Mesh>(null);
  const { still } = useSceneSettings();
  useFrame(({ clock }) => {
    // The lens breathes while the laser waits.
    const material = lens.current?.material as MeshStandardMaterial | undefined;
    if (material) material.emissiveIntensity = still ? 1.6 : 1.4 + Math.sin(clock.elapsedTime * 3) * 0.5;
  });
  const barrels = laserBarrelOffsets(beams);
  // Local -z is the way the laser fires, so the housing sits on the +z (back) edge.
  return (
    <group name={`laser ${direction.toLowerCase()} x${beams}`} rotation-y={directionYaw(direction)}>
      <mesh
        position={[0, FLOOR_TOP + 0.16, 0.41]}
        geometry={box(0.5, 0.32, 0.14)}
        material={surface('#3c434b', 0.5, 0.4)}
        castShadow
        receiveShadow
      />
      <mesh
        position={[0, FLOOR_TOP + 0.335, 0.41]}
        geometry={box(0.52, 0.03, 0.16)}
        material={surface(HAZARD, 0.2, 0.45)}
        castShadow
      />
      {barrels.map((x, index) => (
        <group key={x} position={[x, LASER_HEIGHT, 0.3]}>
          <mesh rotation-x={Math.PI / 2} castShadow>
            <cylinderGeometry args={[0.045, 0.055, 0.14, 14]} />
            <meshStandardMaterial color="#1f242a" metalness={0.6} roughness={0.35} />
          </mesh>
          <mesh ref={index === 0 ? lens : undefined} position-z={LASER_MUZZLE_Z - 0.3} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.032, 0.032, 0.02, 14]} />
            <meshStandardMaterial color={LENS_RED} emissive={LENS_RED} emissiveIntensity={1.6} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
