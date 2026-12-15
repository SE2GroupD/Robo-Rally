import { Canvas, useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import type { AvatarId } from '../../../types/Board';
import { RobotAppearance } from '../../map/board-3d/RobotAppearance';
import { usePrefersReducedMotion } from '../../../hooks/usePrefersReducedMotion';

function Showcase({ avatarId, still }: { avatarId: AvatarId; still: boolean }) {
  const robot = useRef<Group>(null);
  useFrame((_, delta) => {
    if (robot.current && !still) robot.current.rotation.y += delta * 0.45;
  });
  return (
    <>
      <ambientLight intensity={1.5} />
      <directionalLight position={[2, 4, -3]} intensity={3} />
      <directionalLight position={[-2, 1, 2]} intensity={1.2} color="#65dcff" />
      <group ref={robot} rotation-y={-0.4} position={[0, -0.15, 0]}>
        <RobotAppearance avatarId={avatarId} />
      </group>
      <mesh position-y={-0.04} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.37, 0.4, 48]} />
        <meshStandardMaterial color="#f6c945" emissive="#f6c945" emissiveIntensity={1} />
      </mesh>
    </>
  );
}

export default function RobotPreview3D({ avatarId }: { avatarId: AvatarId }) {
  const still = usePrefersReducedMotion();
  return (
    <Canvas camera={{ position: [1.1, 1.2, -2.4], fov: 25 }} dpr={[1, 1.5]} frameloop={still ? 'demand' : 'always'}>
      <Showcase avatarId={avatarId} still={still} />
    </Canvas>
  );
}
