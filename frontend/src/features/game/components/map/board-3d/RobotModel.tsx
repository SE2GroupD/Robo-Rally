import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import { ExtrudeGeometry, Shape, type Group, type Mesh, type MeshStandardMaterial } from 'three';
import type { AvatarId, Direction } from '../../../types/Board';
import { approach, directionYaw, nearestAngle, ROBOT_COLORS } from '../../../data/board3d';
import { FLOOR_TOP, HAZARD, useSceneSettings } from './sceneKit';

interface RobotModelProps {
  avatarId: AvatarId;
  direction: Direction;
  /** World position of the robot's tile centre. */
  position: [number, number];
  isCurrentPlayer?: boolean;
  celebrating?: boolean;
  /** Lets the label layer follow the robot as it moves. */
  onMount?: (group: Group | null) => void;
}

const GLIDE_RATE = 10;
const BURST_SECONDS = 0.9;
const ROBOT_SCALE = 1.3;

/** A rounded slab for the robot's body. */
function chassisGeometry() {
  const [width, depth, radius] = [0.4, 0.5, 0.08];
  const shape = new Shape();
  shape.moveTo(-width / 2 + radius, -depth / 2);
  shape.lineTo(width / 2 - radius, -depth / 2);
  shape.quadraticCurveTo(width / 2, -depth / 2, width / 2, -depth / 2 + radius);
  shape.lineTo(width / 2, depth / 2 - radius);
  shape.quadraticCurveTo(width / 2, depth / 2, width / 2 - radius, depth / 2);
  shape.lineTo(-width / 2 + radius, depth / 2);
  shape.quadraticCurveTo(-width / 2, depth / 2, -width / 2, depth / 2 - radius);
  shape.lineTo(-width / 2, -depth / 2 + radius);
  shape.quadraticCurveTo(-width / 2, -depth / 2, -width / 2 + radius, -depth / 2);
  const geometry = new ExtrudeGeometry(shape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 3,
  });
  return geometry.rotateX(Math.PI / 2).translate(0, 0.12, 0);
}

const CHASSIS = chassisGeometry();

/** A small tracked robot in its avatar's colours, facing north before it turns. */
export function RobotModel({ avatarId, direction, position, isCurrentPlayer, celebrating, onMount }: RobotModelProps) {
  const { still } = useSceneSettings();
  const colors = ROBOT_COLORS[avatarId] ?? ROBOT_COLORS[1];
  const body = useRef<Group>(null);
  const burst = useRef<Mesh>(null);
  const halo = useRef<MeshStandardMaterial>(null);
  const burstTime = useRef(0);
  // Turns go the short way round: a left turn from south never spins three quarters to the right.
  const [facing, setFacing] = useState({ direction, yaw: directionYaw(direction) });
  if (facing.direction !== direction) setFacing({ direction, yaw: nearestAngle(facing.yaw, directionYaw(direction)) });
  // Placed once; after that every frame glides the robot, so a re-render must not snap it into place.
  const [start] = useState(() => ({ position: [position[0], FLOOR_TOP, position[1]] as const, yaw: facing.yaw }));

  useFrame(({ clock }, delta) => {
    const group = body.current!;
    const [x, z] = position;
    group.position.y = FLOOR_TOP;
    if (still) {
      group.position.x = x;
      group.position.z = z;
      group.rotation.y = facing.yaw;
    } else {
      group.position.x = approach(group.position.x, x, GLIDE_RATE, delta);
      group.position.z = approach(group.position.z, z, GLIDE_RATE, delta);
      group.rotation.y = approach(group.rotation.y, facing.yaw, GLIDE_RATE, delta);
    }

    if (halo.current) halo.current.emissiveIntensity = still ? 1.2 : 1 + Math.sin(clock.elapsedTime * 3) * 0.4;

    // The checkpoint ring bursts out twice and fades, like the flat board's.
    const ring = burst.current!;
    if (!celebrating) {
      burstTime.current = 0;
      ring.visible = false;
      return;
    }
    burstTime.current += delta;
    const progress = still ? 0.5 : burstTime.current / BURST_SECONDS;
    ring.visible = progress < 2;
    const growth = progress % 1;
    ring.scale.setScalar(0.4 + growth * 1.5);
    (ring.material as MeshStandardMaterial).opacity = 1 - growth;
    group.position.y = FLOOR_TOP + (still ? 0 : Math.sin(growth * Math.PI) * 0.15);
  });

  return (
    <group
      ref={(group) => {
        body.current = group;
        onMount?.(group);
      }}
      name={`robot ${avatarId}`}
      scale={ROBOT_SCALE}
      position={start.position}
      rotation-y={start.yaw}
    >
      {isCurrentPlayer && (
        <mesh name="your robot" position-y={0.01} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.31, 0.36, 40]} />
          <meshStandardMaterial ref={halo} color={HAZARD} emissive={HAZARD} emissiveIntensity={1.2} transparent opacity={0.9} />
        </mesh>
      )}
      <mesh ref={burst} name="checkpoint burst" position-y={0.05} rotation-x={-Math.PI / 2} visible={false}>
        <ringGeometry args={[0.42, 0.52, 48]} />
        <meshStandardMaterial color={HAZARD} emissive={HAZARD} emissiveIntensity={2} transparent depthWrite={false} />
      </mesh>
      {/* Tracks, rounded at both ends */}
      {[-0.25, 0.25].map((x) => (
        <group key={x} position={[x, 0.08, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.13, 0.16, 0.42]} />
            <meshStandardMaterial color="#1a1d22" metalness={0.4} roughness={0.85} />
          </mesh>
          {[-0.21, 0.21].map((z) => (
            <mesh key={z} position-z={z} rotation-z={Math.PI / 2} castShadow>
              <cylinderGeometry args={[0.08, 0.08, 0.13, 16]} />
              <meshStandardMaterial color="#1a1d22" metalness={0.4} roughness={0.85} />
            </mesh>
          ))}
          <mesh position={[x > 0 ? 0.067 : -0.067, 0, 0]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.05, 0.05, 0.01, 12]} />
            <meshStandardMaterial color={colors.trim} metalness={0.45} roughness={0.3} />
          </mesh>
        </group>
      ))}
      {/* Chassis */}
      <mesh geometry={CHASSIS} position-y={0.15} castShadow receiveShadow>
        <meshStandardMaterial color={colors.body} metalness={0.3} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.24, -0.255]} castShadow>
        <boxGeometry args={[0.28, 0.07, 0.03]} />
        <meshStandardMaterial color={colors.trim} metalness={0.45} roughness={0.3} />
      </mesh>
      {/* Domed head; its eyes look the way the robot faces */}
      <mesh position-y={0.34} castShadow>
        <cylinderGeometry args={[0.17, 0.18, 0.06, 24]} />
        <meshStandardMaterial color="#2a3038" metalness={0.45} roughness={0.3} />
      </mesh>
      <mesh position-y={0.37} castShadow>
        <sphereGeometry args={[0.16, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={colors.trim} metalness={0.35} roughness={0.25} />
      </mesh>
      {[-0.06, 0.06].map((x) => (
        <mesh key={x} position={[x, 0.43, -0.135]}>
          <sphereGeometry args={[0.032, 12, 8]} />
          <meshStandardMaterial color="#7df9ff" emissive="#7df9ff" emissiveIntensity={3} />
        </mesh>
      ))}
      <mesh position={[0.07, 0.58, 0.04]} castShadow>
        <cylinderGeometry args={[0.012, 0.012, 0.16, 6]} />
        <meshStandardMaterial color="#c0c7ce" metalness={0.45} roughness={0.2} />
      </mesh>
      <mesh position={[0.07, 0.67, 0.04]}>
        <sphereGeometry args={[0.035, 12, 8]} />
        <meshStandardMaterial color={colors.body} emissive={colors.body} emissiveIntensity={1.5} />
      </mesh>
    </group>
  );
}
