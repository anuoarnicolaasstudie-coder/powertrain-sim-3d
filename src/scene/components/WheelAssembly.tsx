import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface WheelAssemblyProps {
  zPos: number;
  wheelAngleRef: React.MutableRefObject<number>;
}

const SPOKE_ANGLES = [0, 1, 2, 3, 4].map((i) => (i * Math.PI * 2) / 5);
const ROLLER_GROOVES = [0, 1, 2, 3, 4, 5].map((i) => (i * Math.PI) / 3);

export function WheelAssembly({ zPos, wheelAngleRef }: WheelAssemblyProps) {
  const wheelSpinRef = useRef<THREE.Group>(null);
  const rollerSpinRef = useRef<THREE.Group>(null);

  const sideSign = zPos >= 0 ? 1 : -1;

  useFrame(() => {
    const theta = wheelAngleRef.current;
    if (wheelSpinRef.current) {
      wheelSpinRef.current.rotation.z = -theta;
    }
    // Dyno roller under the tire counter-rotates smoothly
    if (rollerSpinRef.current) {
      rollerSpinRef.current.rotation.z = theta * 4.5;
    }
  });

  return (
    <group position={[0, 0, zPos]}>
      {/* Stationary motorsport brake caliper mounted outside rotating wheel group */}
      <group position={[0.17, 0.04, -sideSign * 0.085]}>
        <mesh castShadow>
          <boxGeometry args={[0.11, 0.17, 0.09]} />
          <meshStandardMaterial color="#dc2626" metalness={0.45} roughness={0.3} />
        </mesh>
        <mesh position={[0.02, 0, sideSign * 0.048]}>
          <boxGeometry args={[0.06, 0.04, 0.01]} />
          <meshStandardMaterial color="#f8fafc" metalness={0.5} roughness={0.35} />
        </mesh>
      </group>

      {/* Stationary dyno roller cradle + counter-rotating knurled drum */}
      <group position={[0, -0.52, 0]}>
        <mesh position={[0, -0.04, sideSign * 0.18]}>
          <boxGeometry args={[0.26, 0.09, 0.04]} />
          <meshStandardMaterial color="#181b21" metalness={0.7} roughness={0.45} />
        </mesh>
        <mesh position={[0, -0.04, -sideSign * 0.18]}>
          <boxGeometry args={[0.26, 0.09, 0.04]} />
          <meshStandardMaterial color="#181b21" metalness={0.7} roughness={0.45} />
        </mesh>
        <group ref={rollerSpinRef}>
          <mesh rotation={[Math.PI / 2, 0, 0]} receiveShadow>
            <cylinderGeometry args={[0.095, 0.095, 0.34, 20]} />
            <meshStandardMaterial color="#3f4654" metalness={0.85} roughness={0.3} />
          </mesh>
          {ROLLER_GROOVES.map((a, idx) => (
            <mesh
              key={`groove-${idx}`}
              position={[0.096 * Math.cos(a), 0.096 * Math.sin(a), 0]}
              rotation={[0, 0, a]}
            >
              <boxGeometry args={[0.01, 0.016, 0.32]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.25} />
            </mesh>
          ))}
        </group>
      </group>

      {/* Rotating wheel, tire, split-spoke alloy rim & ventilated brake disc */}
      <group ref={wheelSpinRef}>
        {/* Tire tread band */}
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.445, 0.445, 0.2, 32]} />
          <meshStandardMaterial color="#14161a" roughness={0.88} metalness={0.08} />
        </mesh>
        {/* Profiled rounded tire sidewalls */}
        {[-0.085, 0.085].map((dz, idx) => (
          <mesh key={`wall-${idx}`} position={[0, 0, dz]}>
            <torusGeometry args={[0.375, 0.072, 12, 32]} />
            <meshStandardMaterial color="#181b20" roughness={0.82} metalness={0.12} />
          </mesh>
        ))}

        {/* Alloy rim outer barrel & hub */}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.295, 0.295, 0.21, 28, 1, true]} />
          <meshStandardMaterial
            color="#a1a1aa"
            metalness={0.92}
            roughness={0.2}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh position={[0, 0, sideSign * 0.04]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.085, 0.095, 0.14, 18]} />
          <meshStandardMaterial color="#71717a" metalness={0.9} roughness={0.22} />
        </mesh>
        <mesh position={[0, 0, sideSign * 0.115]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.042, 0.042, 0.02, 16]} />
          <meshStandardMaterial color="#0ea5e9" metalness={0.75} roughness={0.25} />
        </mesh>

        {/* 5-split-spoke recessed alloy spokes */}
        {SPOKE_ANGLES.map((angle, idx) => (
          <group key={`spoke-pair-${idx}`} rotation={[0, 0, angle]}>
            {[-0.042, 0.042].map((offset, subIdx) => (
              <mesh
                key={`s-${subIdx}`}
                position={[offset, 0.17, sideSign * 0.082]}
                rotation={[0, 0, -offset * 2.2]}
              >
                <boxGeometry args={[0.026, 0.23, 0.024]} />
                <meshStandardMaterial color="#d4d4d8" metalness={0.92} roughness={0.18} />
              </mesh>
            ))}
          </group>
        ))}

        {/* Ventilated/slotted brake rotor disc (inboard) */}
        <group position={[0, 0, -sideSign * 0.085]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.215, 0.215, 0.03, 28]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.92} roughness={0.28} />
          </mesh>
          {SPOKE_ANGLES.map((angle, idx) => (
            <mesh
              key={`slot-${idx}`}
              position={[0.15 * Math.cos(angle), 0.15 * Math.sin(angle), sideSign * 0.016]}
              rotation={[0, 0, angle + 0.3]}
            >
              <boxGeometry args={[0.075, 0.008, 0.005]} />
              <meshStandardMaterial color="#27272a" roughness={0.6} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}
