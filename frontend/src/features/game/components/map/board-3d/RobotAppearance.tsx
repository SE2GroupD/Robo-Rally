import { useMemo } from 'react';
import { ExtrudeGeometry, Shape } from 'three';
import type { AvatarId } from '../../../types/Board';

const DARK = '#202830';
const SILVER = '#bdc3c7';

/** Rounded armor adds highlights while keeping the robots readable at board scale. */
function Armor({ size, position, color }: { size: [number, number, number]; position: [number, number, number]; color: string }) {
  const [width, height, depth] = size;
  const geometry = useMemo(() => {
    const r = Math.min(width, height) * 0.12;
    const x = -width / 2;
    const y = -height / 2;
    const shape = new Shape();
    shape.moveTo(x + r, y);
    shape.lineTo(x + width - r, y);
    shape.quadraticCurveTo(x + width, y, x + width, y + r);
    shape.lineTo(x + width, y + height - r);
    shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    shape.lineTo(x + r, y + height);
    shape.quadraticCurveTo(x, y + height, x, y + height - r);
    shape.lineTo(x, y + r);
    shape.quadraticCurveTo(x, y, x + r, y);
    const result = new ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelSize: 0.01,
      bevelThickness: 0.01,
      bevelSegments: 3,
    });
    result.translate(0, 0, -depth / 2);
    return result;
  }, [width, height, depth]);
  return (
    <mesh position={position} geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial color={color} metalness={0.45} roughness={0.3} />
    </mesh>
  );
}

function Rivets({ y, z, xs = [-0.12, 0.12] }: { y: number; z: number; xs?: number[] }) {
  return xs.map((x) => (
    <mesh key={x} position={[x, y, z]}>
      <sphereGeometry args={[0.012, 8, 6]} />
      <meshStandardMaterial color="#d6e2e8" metalness={0.8} roughness={0.3} />
    </mesh>
  ));
}

function Eyes({ y = 0.39, z = -0.19 }: { y?: number; z?: number }) {
  return [-0.075, 0.075].map((x) => (
    <group key={x} position={[x, y, z]}>
      <mesh>
        <sphereGeometry args={[0.045, 12, 8]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      <mesh position-z={-0.037}>
        <sphereGeometry args={[0.02, 10, 8]} />
        <meshStandardMaterial color="#17212c" />
      </mesh>
    </group>
  ));
}

function Wheels() {
  return [-0.24, 0.24].map((x) => (
    <group key={x} position={[x, 0.1, 0]} rotation-z={Math.PI / 2}>
      <mesh castShadow>
        <cylinderGeometry args={[0.1, 0.1, 0.1, 20]} />
        <meshStandardMaterial color={DARK} roughness={0.8} />
      </mesh>
      <mesh position-y={x > 0 ? -0.052 : 0.052}>
        <cylinderGeometry args={[0.054, 0.054, 0.01, 16]} />
        <meshStandardMaterial color="#8598a2" metalness={0.85} roughness={0.25} />
      </mesh>
      <mesh position-y={x > 0 ? -0.059 : 0.059}>
        <cylinderGeometry args={[0.021, 0.021, 0.012, 12]} />
        <meshStandardMaterial color="#26323c" metalness={0.7} />
      </mesh>
    </group>
  ));
}

/** Each silhouette reflects the robot selected in the lobby; forward is negative Z. */
export function RobotAppearance({ avatarId }: { avatarId: AvatarId }) {
  switch (avatarId) {
    case 2:
      return (
        <group name="purple hammer robot">
          <Wheels />
          <mesh position={[0, 0.25, 0]} castShadow>
            <sphereGeometry args={[0.22, 24, 16]} />
            <meshStandardMaterial color="#8e44ad" metalness={0.35} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.18, 0]} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.19, 0.018, 8, 32]} />
            <meshStandardMaterial color="#d3a6e5" metalness={0.75} />
          </mesh>
          <mesh position={[0, 0.45, 0]}>
            <sphereGeometry args={[0.06, 16, 10]} />
            <meshStandardMaterial color="#bd87d0" metalness={0.65} />
          </mesh>
          <Eyes y={0.33} z={-0.18} />
          <mesh position={[0, 0.29, -0.22]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.023, 0.023, 0.25, 12]} />
            <meshStandardMaterial color={SILVER} metalness={0.7} />
          </mesh>
          <mesh position={[0, 0.29, -0.35]} castShadow>
            <boxGeometry args={[0.27, 0.1, 0.09]} />
            <meshStandardMaterial color="#425364" metalness={0.6} />
          </mesh>
        </group>
      );
    case 3:
      return (
        <group name="orange screen robot">
          <Wheels />
          <Armor position={[0, 0.28, 0]} size={[0.42, 0.32, 0.28]} color="#d35400" />
          <mesh position={[0, 0.3, -0.145]}>
            <boxGeometry args={[0.33, 0.16, 0.012]} />
            <meshStandardMaterial color="#ecf0f1" emissive="#d5faff" emissiveIntensity={0.25} />
          </mesh>
          <Eyes y={0.3} z={-0.16} />
          <Rivets y={0.4} z={-0.155} xs={[-0.18, 0.18]} />
          <mesh position={[0, 0.46, 0.02]}>
            <boxGeometry args={[0.27, 0.018, 0.15]} />
            <meshStandardMaterial color="#f9a35a" metalness={0.5} />
          </mesh>
          <mesh position={[-0.14, 0.52, 0.06]} rotation-z={0.45}>
            <cylinderGeometry args={[0.01, 0.01, 0.2, 8]} />
            <meshStandardMaterial color={SILVER} metalness={0.7} />
          </mesh>
          <mesh position={[-0.18, 0.61, 0.06]}>
            <sphereGeometry args={[0.03, 12, 8]} />
            <meshStandardMaterial color="#e74c3c" emissive="#e74c3c" />
          </mesh>
        </group>
      );
    case 4:
      return (
        <group name="green racer robot">
          <Wheels />
          <Armor position={[0, 0.22, 0]} size={[0.38, 0.2, 0.43]} color="#27ae60" />
          <mesh position={[0, 0.34, 0.06]} castShadow>
            <boxGeometry args={[0.27, 0.1, 0.2]} />
            <meshStandardMaterial color="#166b48" metalness={0.35} />
          </mesh>
          <Eyes y={0.26} z={-0.21} />
          <mesh position={[0, 0.33, -0.09]}>
            <boxGeometry args={[0.045, 0.012, 0.22]} />
            <meshStandardMaterial color="#d6f4a8" metalness={0.35} />
          </mesh>
          <mesh position={[0, 0.15, -0.23]}>
            <boxGeometry args={[0.3, 0.045, 0.04]} />
            <meshStandardMaterial color="#8fa0a3" metalness={0.8} />
          </mesh>
          {[-0.1, 0, 0.1].map((x) => (
            <mesh key={x} position={[x, 0.37, 0.17]}>
              <cylinderGeometry args={[0.025, 0.025, 0.19, 10]} />
              <meshStandardMaterial color={SILVER} metalness={0.7} />
            </mesh>
          ))}
        </group>
      );
    case 5:
      return (
        <group name="yellow boxing robot">
          <Wheels />
          <Armor position={[0, 0.28, 0]} size={[0.3, 0.34, 0.26]} color="#f1c40f" />
          <mesh position={[0, 0.32, -0.136]}>
            <boxGeometry args={[0.2, 0.06, 0.018]} />
            <meshStandardMaterial color="#e74c3c" emissive="#e74c3c" emissiveIntensity={1.2} />
          </mesh>
          <Rivets y={0.4} z={-0.15} />
          <mesh position={[0, 0.47, 0]}>
            <boxGeometry args={[0.19, 0.025, 0.19]} />
            <meshStandardMaterial color="#ffe074" metalness={0.5} />
          </mesh>
          {[-1, 1].map((side) => (
            <group key={side}>
              <mesh position={[side * 0.22, 0.24, 0]} rotation-z={side * 0.55}>
                <capsuleGeometry args={[0.045, 0.17, 4, 8]} />
                <meshStandardMaterial color={SILVER} metalness={0.7} />
              </mesh>
              <mesh position={[side * 0.26, 0.16, -0.14]} castShadow>
                <sphereGeometry args={[0.075, 12, 10]} />
                <meshStandardMaterial color="#7f8c8d" metalness={0.6} />
              </mesh>
            </group>
          ))}
        </group>
      );
    case 6:
      return (
        <group name="blue saucer robot">
          <mesh position={[0, 0.17, 0]} castShadow>
            <cylinderGeometry args={[0.25, 0.22, 0.1, 32]} />
            <meshStandardMaterial color="#2c3e50" metalness={0.7} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.25, 0]} castShadow>
            <sphereGeometry args={[0.2, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#3498db" metalness={0.45} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.23, 0]} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.225, 0.012, 8, 32]} />
            <meshStandardMaterial color="#86ddf7" emissive="#2f9fdb" emissiveIntensity={0.7} metalness={0.7} />
          </mesh>
          <mesh position={[0, 0.44, 0]}>
            <sphereGeometry args={[0.035, 12, 8]} />
            <meshStandardMaterial color="#d5faff" emissive="#71dcff" emissiveIntensity={1} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 0.24, 0.2, 0]}>
              <sphereGeometry args={[0.045, 12, 8]} />
              <meshStandardMaterial color="#f1c40f" emissive="#f1c40f" emissiveIntensity={1} />
            </mesh>
          ))}
          <mesh position={[0, 0.25, -0.2]} rotation-x={-Math.PI / 2}>
            <coneGeometry args={[0.075, 0.16, 3]} />
            <meshStandardMaterial color="#f1c40f" emissive="#f1c40f" emissiveIntensity={0.4} />
          </mesh>
        </group>
      );
    default:
      return (
        <group name="red tracked robot">
          {[-0.23, 0.23].map((x) => (
            <mesh key={x} position={[x, 0.11, 0]} castShadow>
              <boxGeometry args={[0.11, 0.19, 0.42]} />
              <meshStandardMaterial color={DARK} roughness={0.8} />
            </mesh>
          ))}
          <Armor position={[0, 0.23, 0]} size={[0.34, 0.23, 0.34]} color="#c0392b" />
          <Rivets y={0.3} z={-0.185} />
          {[-0.23, 0.23].flatMap((x) =>
            [-0.14, 0, 0.14].map((z) => (
              <mesh key={`${x}-${z}`} position={[x, 0.21, z]}>
                <boxGeometry args={[0.115, 0.018, 0.03]} />
                <meshStandardMaterial color="#64727a" metalness={0.6} />
              </mesh>
            )),
          )}
          <mesh position={[0, 0.34, 0]}>
            <boxGeometry args={[0.25, 0.04, 0.24]} />
            <meshStandardMaterial color="#e74c3c" metalness={0.4} />
          </mesh>
          <mesh position={[0, 0.25, -0.24]} rotation-x={Math.PI / 2} castShadow>
            <cylinderGeometry args={[0.055, 0.065, 0.25, 16]} />
            <meshStandardMaterial color="#7f8c8d" metalness={0.7} />
          </mesh>
          <mesh position={[0, 0.25, -0.37]} rotation-x={Math.PI / 2}>
            <circleGeometry args={[0.04, 16]} />
            <meshStandardMaterial color="#10161c" side={2} />
          </mesh>
        </group>
      );
  }
}
