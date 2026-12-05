import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { POWERTRAIN_Y, ROLLER_R, TIRE_OUTER_R } from '../visualSpeed';

interface WheelAssemblyProps {
  zPos: number;
  wheelAngleRef: React.MutableRefObject<number>;
}

const SPOKE_ANGLES = [0, 1, 2, 3, 4].map((i) => (i * Math.PI * 2) / 5);
const ROLLER_GROOVES = [0, 1, 2, 3, 4, 5].map((i) => (i * Math.PI) / 3);

// Exact tangency: tire bottom at -TIRE_OUTER_R, roller center at -(TIRE_OUTER_R + ROLLER_R)
const ROLLER_LOCAL_Y = -(TIRE_OUTER_R + ROLLER_R);
const BED_BASE_H = 0.03;
const BED_BASE_LOCAL_Y = -POWERTRAIN_Y + BED_BASE_H * 0.5;
const STANCHION_H = ROLLER_LOCAL_Y - (BED_BASE_LOCAL_Y + BED_BASE_H * 0.5);

export function WheelAssembly({ zPos, wheelAngleRef }: WheelAssemblyProps) {
  const wheelSpinRef = useRef<THREE.Group>(null);
  const rollerSpinRef = useRef<THREE.Group>(null);

  const sideSign = zPos >= 0 ? 1 : -1;
  const sideName = zPos >= 0 ? 'R' : 'L';

  useFrame(() => {
    const theta = wheelAngleRef.current;
    if (wheelSpinRef.current) {
      wheelSpinRef.current.rotation.z = -theta;
    }
    if (rollerSpinRef.current) {
      rollerSpinRef.current.rotation.z = theta * (TIRE_OUTER_R / ROLLER_R);
    }
  });

  return (
    <group position={[0, 0, zPos]}>
      {/* Stationary motorsport brake caliper mounted outside rotating wheel group */}
      <group name={`Caliper_${sideName}`} position={[0.17, 0.04, -sideSign * 0.085]}>
        <mesh castShadow>
          <boxGeometry args={[0.11, 0.17, 0.09]} />
          <meshStandardMaterial color="#dc2626" metalness={0.45} roughness={0.3} />
        </mesh>
        <mesh position={[0.02, 0, sideSign * 0.048]}>
          <boxGeometry args={[0.06, 0.04, 0.01]} />
          <meshStandardMaterial color="#f8fafc" metalness={0.5} roughness={0.35} />
        </mesh>
      </group>

      {/* Grounded dyno bed base flush on y=0 + bearing stanchions + tangent roller */}
      <group>
        <mesh position={[0, BED_BASE_LOCAL_Y, 0]} receiveShadow>
          <boxGeometry args={[0.42, BED_BASE_H, 0.44]} />
          <meshStandardMaterial color="#181b21" metalness={0.7} roughness={0.45} />
        </mesh>
        {[-0.19, 0.19].map((sz, idx) => (
          <mesh
            key={`stanchion-${idx}`}
            position={[0, BED_BASE_LOCAL_Y + BED_BASE_H * 0.5 + STANCHION_H * 0.5, sz]}
            castShadow
          >
            <boxGeometry args={[0.16, STANCHION_H + 0.05, 0.04]} />
            <meshStandardMaterial color="#272b34" metalness={0.75} roughness={0.38} />
          </mesh>
        ))}

        <group ref={rollerSpinRef} position={[0, ROLLER_LOCAL_Y, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} receiveShadow castShadow>
            <cylinderGeometry args={[ROLLER_R, ROLLER_R, 0.34, 24]} />
            <meshStandardMaterial color="#3f4654" metalness={0.85} roughness={0.3} />
          </mesh>
          {ROLLER_GROOVES.map((a, idx) => (
            <mesh
              key={`groove-${idx}`}
              position={[(ROLLER_R + 0.002) * Math.cos(a), (ROLLER_R + 0.002) * Math.sin(a), 0]}
              rotation={[0, 0, a]}
            >
              <boxGeometry args={[0.008, 0.014, 0.32]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.82} roughness={0.25} />
            </mesh>
          ))}
        </group>
      </group>

      {/* Rotating wheel, tire, split-spoke alloy rim & ventilated brake disc */}
      <group ref={wheelSpinRef} name={`Wheel_${sideName}`}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[TIRE_OUTER_R, TIRE_OUTER_R, 0.2, 32]} />
          <meshStandardMaterial color="#14161a" roughness={0.88} metalness={0.08} />
        </mesh>
        {[-0.085, 0.085].map((dz, idx) => (
          <mesh key={`wall-${idx}`} position={[0, 0, dz]}>
            <torusGeometry args={[0.373, 0.072, 12, 32]} />
            <meshStandardMaterial color="#181b20" roughness={0.82} metalness={0.12} />
          </mesh>
        ))}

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
