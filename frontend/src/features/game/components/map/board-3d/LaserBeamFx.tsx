import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { type Group, type Mesh, type MeshStandardMaterial } from 'three';
import { directionYaw, tileCenter, type Board3DData } from '../../../data/board3d';
import { FLOOR_TOP, LASER_HEIGHT, laserBarrelOffsets, useSceneSettings } from './sceneKit';
import type { LaserBeamDto } from '../../../types/GameStateDto';
import { BOARD_MUZZLE_Z, ROBOT_MUZZLE_Z, beamReach, firedByRobot } from '../../../data/laserBeams';

const ROBOT_BEAM_HEIGHT = FLOOR_TOP + 0.42;
const BEAM_RED = '#ff3b30';
const FIRE_SECONDS = 0.55;

/**
 * One laser firing: a hot core and a soft glow shoot out along the beam, flash at its end and fade.
 * It animates from the moment it is mounted, so mount a new one for every register that fires.
 */
export function LaserBeamFx({
  beam,
  board,
  color = BEAM_RED,
}: {
  beam: LaserBeamDto;
  board: Pick<Board3DData, 'width' | 'height'>;
  color?: string;
}) {
  const [x, z] = tileCenter(beam.x, beam.y, board);
  const reach = beamReach(beam);
  const robotBeam = firedByRobot(beam);
  const muzzleZ = robotBeam ? ROBOT_MUZZLE_Z : BOARD_MUZZLE_Z;
  return (
    <group
      name={`laser beam ${beam.direction.toLowerCase()}`}
      position={[x, robotBeam ? ROBOT_BEAM_HEIGHT : LASER_HEIGHT, z]}
      rotation-y={directionYaw(beam.direction)}
    >
      {laserBarrelOffsets(beam.beams).map((offset) => (
        <FiringRay key={offset} offset={offset} reach={reach} muzzleZ={muzzleZ} color={color} />
      ))}
    </group>
  );
}

function FiringRay({ offset, reach, muzzleZ, color }: { offset: number; reach: number; muzzleZ: number; color: string }) {
  const { still } = useSceneSettings();
  const core = useRef<Mesh>(null);
  const glowBeam = useRef<Mesh>(null);
  const impact = useRef<Mesh>(null);
  const root = useRef<Group>(null);
  const age = useRef(0);
  // From the muzzle to the end of the beam, along local -z (the way an unturned model faces).
  const length = Math.max(0.1, muzzleZ + reach);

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
    <group ref={root} position-x={offset}>
      <mesh ref={core} rotation-x={Math.PI / 2} position-z={muzzleZ}>
        <cylinderGeometry args={[0.025, 0.025, length, 10]} />
        <meshStandardMaterial color="#ffffff" emissive={color} emissiveIntensity={4} transparent depthWrite={false} />
      </mesh>
      <mesh ref={glowBeam} rotation-x={Math.PI / 2} position-z={muzzleZ}>
        <cylinderGeometry args={[0.08, 0.08, length, 12]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2} transparent depthWrite={false} />
      </mesh>
      <mesh ref={impact} position-z={-reach} visible={false}>
        <sphereGeometry args={[0.16, 14, 10]} />
        <meshStandardMaterial color="#ffffff" emissive={color} emissiveIntensity={4} transparent depthWrite={false} />
      </mesh>
    </group>
  );
}

/** The thin, unanimated laser guide painted permanently between an emitter and its stopping point. */
export function StaticLaserBeamFx({ beam, board }: { beam: LaserBeamDto; board: Pick<Board3DData, 'width' | 'height'> }) {
  const [x, z] = tileCenter(beam.x, beam.y, board);
  const reach = beamReach(beam);
  const length = BOARD_MUZZLE_Z + reach;

  return (
    <group
      name={`static laser beam ${beam.direction.toLowerCase()}`}
      position={[x, LASER_HEIGHT, z]}
      rotation-y={directionYaw(beam.direction)}
    >
      {laserBarrelOffsets(beam.beams).map((offset) => (
        <mesh key={offset} rotation-x={Math.PI / 2} position={[offset, 0, BOARD_MUZZLE_Z - length / 2]}>
          <cylinderGeometry args={[0.012, 0.012, length, 8]} />
          <meshStandardMaterial color={BEAM_RED} emissive={BEAM_RED} emissiveIntensity={0.8} transparent opacity={0.72} />
        </mesh>
      ))}
    </group>
  );
}
