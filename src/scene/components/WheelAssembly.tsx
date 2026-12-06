import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { POWERTRAIN_Y, ROLLER_R, TIRE_OUTER_R } from '../visualSpeed';

interface WheelAssemblyProps {
  zPos: number;
  wheelAngleRef: React.MutableRefObject<number>;
}

const SPOKE_ANGLES = [0, 1, 2, 3, 4].map((i) => (i * Math.PI * 2) / 5);
const DRILL_ANGLES = Array.from({ length: 10 }, (_, i) => (i * Math.PI * 2) / 10);
const ROLLER_GROOVES = [0, 1, 2, 3, 4, 5].map((i) => (i * Math.PI) / 3);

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
    if (wheelSpinRef.current) wheelSpinRef.current.rotation.z = -theta;
    if (rollerSpinRef.current) rollerSpinRef.current.rotation.z = theta * (TIRE_OUTER_R / ROLLER_R);
  });

  return (
    <group position={[0, 0, zPos]}>
      {/* Stationary Sculpted 6-Piston Rosso Corsa Monobloc Caliper */}
      <group name={`Caliper_${sideName}`} position={[0.175, 0.03, -sideSign * 0.085]} rotation={[0, 0, 0.18]}>
        <mesh castShadow>
          <boxGeometry args={[0.115, 0.22, 0.095]} />
          <meshStandardMaterial color="#da291c" metalness={0.48} roughness={0.28} />
        </mesh>
        {[-0.06, 0, 0.06].map((py, idx) => (
          <mesh key={`piston-boss-${idx}`} position={[0.04, py, sideSign * 0.048]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.022, 0.022, 0.014, 12]} />
            <meshStandardMaterial color="#b01e0a" metalness={0.55} roughness={0.3} />
          </mesh>
        ))}
        <mesh position={[0.01, 0, sideSign * 0.05]}>
          <boxGeometry args={[0.045, 0.08, 0.008]} />
          <meshStandardMaterial color="#f6e500" roughness={0.35} />
        </mesh>
      </group>

      {/* Grounded Dyno Bed Base Flush on y=0 + Stanchions + Tangent Roller */}
      <group>
        <mesh position={[0, BED_BASE_LOCAL_Y, 0]} receiveShadow>
          <boxGeometry args={[0.42, BED_BASE_H, 0.44]} />
          <meshStandardMaterial color="#202020" metalness={0.68} roughness={0.44} />
        </mesh>
        {[-0.19, 0.19].map((sz, idx) => (
          <mesh
            key={`stanchion-${idx}`}
            position={[0, BED_BASE_LOCAL_Y + BED_BASE_H * 0.5 + STANCHION_H * 0.5, sz]}
            castShadow
          >
            <boxGeometry args={[0.16, STANCHION_H + 0.05, 0.04]} />
            <meshStandardMaterial color="#303030" metalness={0.75} roughness={0.38} />
          </mesh>
        ))}

        <group ref={rollerSpinRef} position={[0, ROLLER_LOCAL_Y, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} receiveShadow castShadow>
            <cylinderGeometry args={[ROLLER_R, ROLLER_R, 0.34, 24]} />
            <meshStandardMaterial color="#4b5563" metalness={0.85} roughness={0.28} />
          </mesh>
          {ROLLER_GROOVES.map((a, idx) => (
            <mesh
              key={`groove-${idx}`}
              position={[(ROLLER_R + 0.002) * Math.cos(a), (ROLLER_R + 0.002) * Math.sin(a), 0]}
              rotation={[0, 0, a]}
            >
              <boxGeometry args={[0.008, 0.014, 0.32]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.24} />
            </mesh>
          ))}
        </group>
      </group>

      {/* Rotating Wheel, Split-Spoke Alloy Rim, 5 Lug Bolts & Two-Piece Floating Rotor */}
      <group ref={wheelSpinRef} name={`Wheel_${sideName}`}>
        {/* Open-ended tire tread band so hollow rim, spokes, floating rotor & caliper are 100% visible */}
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[TIRE_OUTER_R, TIRE_OUTER_R, 0.2, 32, 1, true]} />
          <meshStandardMaterial color="#16181c" roughness={0.86} metalness={0.08} side={THREE.DoubleSide} />
        </mesh>
        {[-0.085, 0.085].map((dz, idx) => (
          <mesh key={`wall-${idx}`} position={[0, 0, dz]}>
            <torusGeometry args={[0.373, 0.072, 12, 32]} />
            <meshStandardMaterial color="#1d2026" roughness={0.82} metalness={0.12} />
          </mesh>
        ))}

        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.295, 0.295, 0.21, 28, 1, true]} />
          <meshStandardMaterial color="#b4bcc8" metalness={0.92} roughness={0.18} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 0, sideSign * 0.04]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.085, 0.095, 0.14, 18]} />
          <meshStandardMaterial color="#71717a" metalness={0.9} roughness={0.22} />
        </mesh>
        <mesh position={[0, 0, sideSign * 0.115]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.04, 0.04, 0.02, 16]} />
          <meshStandardMaterial color="#f6e500" metalness={0.6} roughness={0.25} />
        </mesh>

        {/* 5 Lug Bolts & 5-Split-Spoke Alloy Spokes */}
        {SPOKE_ANGLES.map((angle, idx) => (
          <group key={`spoke-pair-${idx}`} rotation={[0, 0, angle]}>
            <mesh position={[0, 0.062, sideSign * 0.112]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.011, 0.011, 0.022, 6]} />
              <meshStandardMaterial color="#e5e7eb" metalness={0.94} roughness={0.16} />
            </mesh>
            {[-0.042, 0.042].map((offset, subIdx) => (
              <mesh
                key={`s-${subIdx}`}
                position={[offset, 0.17, sideSign * 0.082]}
                rotation={[0, 0, -offset * 2.2]}
              >
                <boxGeometry args={[0.026, 0.23, 0.024]} />
                <meshStandardMaterial color="#d4d8e0" metalness={0.92} roughness={0.18} />
              </mesh>
            ))}
          </group>
        ))}

        {/* Two-Piece Cross-Drilled & Slotted Floating Brake Rotor */}
        <group position={[0, 0, -sideSign * 0.085]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.22, 0.22, 0.028, 30]} />
            <meshStandardMaterial color="#b0b8c4" metalness={0.92} roughness={0.24} />
          </mesh>
          {/* Dark anodized aluminum center hat */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.115, 0.125, 0.036, 22]} />
            <meshStandardMaterial color="#262626" metalness={0.78} roughness={0.32} />
          </mesh>
          {DRILL_ANGLES.map((angle, idx) => (
            <group key={`drill-${idx}`} rotation={[0, 0, angle]}>
              <mesh position={[0.165, 0, sideSign * 0.015]} rotation={[0, 0, 0.35]}>
                <boxGeometry args={[0.065, 0.007, 0.004]} />
                <meshStandardMaterial color="#181818" roughness={0.6} />
              </mesh>
              <mesh position={[0.118, 0, sideSign * 0.018]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.008, 0.008, 0.008, 8]} />
                <meshStandardMaterial color="#d4a048" metalness={0.9} roughness={0.2} />
              </mesh>
            </group>
          ))}
        </group>
      </group>
    </group>
  );
}
