import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { type Group, type Mesh, type MeshStandardMaterial } from 'three';
import type { LaserBeamDto } from '../../../types/GameStateDto';
import { directionYaw, tileCenter, type Board3DData } from '../../../data/board3d';
import { FLOOR_TOP, useSceneSettings } from './sceneKit';

const BOARD_BEAM_HEIGHT = FLOOR_TOP + 0.17;
/** A robot's laser leaves its front at about the height of its body. */
const ROBOT_BEAM_HEIGHT = FLOOR_TOP + 0.42;
const BEAM_RED = '#ff3b30';
/** Where the barrels end along the laser's local z axis (the emitter's lenses; it fires towards -z). */
const BOARD_MUZZLE_Z = 0.225;
/** A robot's beam starts just in front of the robot, which stands on the middle of its tile. */
const ROBOT_MUZZLE_Z = -0.3;
const FIRE_SECONDS = 0.55;

/** True for a beam fired by a robot, false for a board laser. */
export const firedByRobot = (beam: LaserBeamDto) => Boolean(beam.shooterPlayerId);

/** How far, in tiles from the laser's own centre, the beam reaches along its direction. */
export function beamReach(beam: LaserBeamDto) {
  const length = Math.abs(beam.endX - beam.x) + Math.abs(beam.endY - beam.y);
  // A beam that hit a robot ends at the middle of its tile; one stopped by a wall, the antenna or the edge, at the tile's edge.
  return length + (beam.hitPlayerId ? 0 : 0.5);
}

/** The length of the drawn beam: from the barrel (or the front of the shooting robot) to the end of the beam. */
export function beamLength(beam: LaserBeamDto) {
  return (firedByRobot(beam) ? ROBOT_MUZZLE_Z : BOARD_MUZZLE_Z) + beamReach(beam);
}

/**
 * One laser firing: a hot core and a soft red glow shoot out along the beam, flash at its end and fade.
 * It animates from the moment it is mounted, so mount a new one for every register that fires.
 */
export function LaserBeamFx({
  beam,
  board,
  color = BEAM_RED,
}: {
  beam: LaserBeamDto;
  board: Pick<Board3DData, 'width' | 'height'>;
  /** Robots' beams are drawn in the colour of the robot that fired them. */
  color?: string;
}) {
  const { still } = useSceneSettings();
  const core = useRef<Mesh>(null);
  const glowBeam = useRef<Mesh>(null);
  const impact = useRef<Mesh>(null);
  const root = useRef<Group>(null);
  const age = useRef(0);
  const [x, z] = tileCenter(beam.x, beam.y, board);
  // From the muzzle to the end of the beam, along local -z (the way an unturned model faces).
  const reach = beamReach(beam);
  const muzzleZ = firedByRobot(beam) ? ROBOT_MUZZLE_Z : BOARD_MUZZLE_Z;
  const length = Math.max(0.1, beamLength(beam));

  useFrame((_, delta) => {
    age.current += delta;
    const progress = still ? 0.3 : Math.min(age.current / FIRE_SECONDS, 1);
    // Shoots out in the first fifth, burns, then thins out and fades.
    const reachNow = Math.min(progress / 0.2, 1);
    const fade = progress < 0.35 ? 1 : 1 - (progress - 0.35) / 0.65;
    const thin = progress < 0.35 ? 1 : 0.35 + fade * 0.65;
    if (core.current && glowBeam.current && root.current) {
      root.current.visible = progress < 1;
      core.current.scale.set(thin, reachNow, thin);
      glowBeam.current.scale.set(thin * (1 + progress * 0.6), reachNow, thin * (1 + progress * 0.6));
      // It grows out of the muzzle, so the near end stays put while the far end travels.
      core.current.position.z = muzzleZ - (length * reachNow) / 2;
      glowBeam.current.position.z = core.current.position.z;
      (core.current.material as MeshStandardMaterial).opacity = fade;
      (glowBeam.current.material as MeshStandardMaterial).opacity = 0.35 * fade;
    }
    if (impact.current) {
      impact.current.visible = reachNow >= 1 && progress < 0.8;
      impact.current.scale.setScalar(0.6 + progress * 1.4);
      (impact.current.material as MeshStandardMaterial).opacity = Math.max(0, 0.9 - progress * 1.1);
    }
  });

  return (
    <group
      name={`laser beam ${beam.direction.toLowerCase()}`}
      position={[x, firedByRobot(beam) ? ROBOT_BEAM_HEIGHT : BOARD_BEAM_HEIGHT, z]}
      rotation-y={directionYaw(beam.direction)}
    >
      <group ref={root}>
        <mesh ref={core} rotation-x={Math.PI / 2} position-z={muzzleZ}>
          <cylinderGeometry args={[0.025 + 0.012 * (beam.beams - 1), 0.025 + 0.012 * (beam.beams - 1), length, 10]} />
          <meshStandardMaterial color="#ffffff" emissive={color} emissiveIntensity={4} transparent depthWrite={false} />
        </mesh>
        <mesh ref={glowBeam} rotation-x={Math.PI / 2} position-z={muzzleZ}>
          <cylinderGeometry args={[0.08 + 0.03 * (beam.beams - 1), 0.08 + 0.03 * (beam.beams - 1), length, 12]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2} transparent depthWrite={false} />
        </mesh>
        <mesh ref={impact} position-z={-reach} visible={false}>
          <sphereGeometry args={[0.16, 14, 10]} />
          <meshStandardMaterial color="#ffffff" emissive={color} emissiveIntensity={4} transparent depthWrite={false} />
        </mesh>
      </group>
    </group>
  );
}
