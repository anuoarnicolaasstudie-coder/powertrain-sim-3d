import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimState } from '../../types/powertrain';
import { STUDIO_PBR } from '../materials/pbrPalette';
import { applyBrakeRotorGlow } from '../materials/materialTuning';
import { TIRE_OUTER_R } from '../visualSpeed';

interface WheelAssemblyProps {
  zPos: number;
  wheelAngleRef: React.MutableRefObject<number>;
  simStateRef?: React.MutableRefObject<SimState>;
  discTempC?: number;
}

const SPOKE_ANGLES = [0, 1, 2, 3, 4].map((i) => (i * Math.PI * 2) / 5);
const DRILL_ANGLES = Array.from({ length: 10 }, (_, i) => (i * Math.PI * 2) / 10);

export function WheelAssembly({ zPos, wheelAngleRef, simStateRef, discTempC }: WheelAssemblyProps) {
  const wheelSpinRef = useRef<THREE.Group>(null);
  const rotorMeshRef = useRef<THREE.Mesh>(null);
  const rotorMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const sideSign = zPos >= 0 ? 1 : -1;
  const sideName = zPos >= 0 ? 'R' : 'L';

  useFrame(() => {
    if (wheelSpinRef.current) wheelSpinRef.current.rotation.z = -wheelAngleRef.current;
    if (rotorMatRef.current && !rotorMeshRef.current?.userData.__wasHighlighted) {
      const tempC = discTempC ?? simStateRef?.current.brakes.discTempC ?? 25;
      applyBrakeRotorGlow(rotorMatRef.current, tempC);
    }
  });

  return (
    <group position={[0, 0, zPos]}>
      {/* Stationary Sculpted 6-Piston Rosso Corsa Brembo Monobloc Caliper */}
      <group
        name={`Caliper_${sideName}`}
        position={[0.175, 0.03, -sideSign * 0.085]}
        rotation={[0, 0, 0.18]}
      >
        <mesh castShadow>
          <boxGeometry args={[0.115, 0.22, 0.095]} />
          <meshStandardMaterial
            color={STUDIO_PBR.rossoCaliper.color}
            metalness={STUDIO_PBR.rossoCaliper.metalness}
            roughness={STUDIO_PBR.rossoCaliper.roughness}
          />
        </mesh>
        {[-0.06, 0, 0.06].map((py, idx) => (
          <mesh
            key={`piston-boss-${idx}`}
            position={[0.04, py, sideSign * 0.048]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <cylinderGeometry args={[0.022, 0.022, 0.014, 12]} />
            <meshStandardMaterial color="#b01e0a" metalness={0.55} roughness={0.28} />
          </mesh>
        ))}
        <mesh position={[0.01, 0, sideSign * 0.05]}>
          <boxGeometry args={[0.045, 0.08, 0.008]} />
          <meshStandardMaterial color="#f6e500" roughness={0.32} />
        </mesh>
      </group>

      {/* Rotating Wheel, Concave Split-Spoke Billet Rim, 5 Lug Bolts & Floating Rotor */}
      <group ref={wheelSpinRef} name={`Wheel_${sideName}`}>
        <group name={`Wheel_${sideName}_Tire`}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[TIRE_OUTER_R, TIRE_OUTER_R, 0.2, 32, 1, true]} />
            <meshStandardMaterial
              color={STUDIO_PBR.matteCarbonRubber.color}
              roughness={STUDIO_PBR.matteCarbonRubber.roughness}
              metalness={STUDIO_PBR.matteCarbonRubber.metalness}
              side={THREE.DoubleSide}
            />
          </mesh>
          {[-0.085, 0.085].map((dz, idx) => (
            <mesh key={`wall-${idx}`} position={[0, 0, dz]}>
              <torusGeometry args={[0.373, 0.072, 12, 32]} />
              <meshStandardMaterial color="#1d2026" roughness={0.82} metalness={0.1} />
            </mesh>
          ))}
        </group>

        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.295, 0.295, 0.21, 28, 1, true]} />
          <meshStandardMaterial
            color={STUDIO_PBR.cncBillet.color}
            metalness={STUDIO_PBR.cncBillet.metalness}
            roughness={STUDIO_PBR.cncBillet.roughness}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh position={[0, 0, sideSign * 0.04]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.085, 0.095, 0.14, 18]} />
          <meshStandardMaterial color="#71717a" metalness={0.9} roughness={0.22} />
        </mesh>
        <mesh position={[0, 0, sideSign * 0.115]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.04, 0.04, 0.02, 16]} />
          <meshStandardMaterial color="#f6e500" metalness={0.6} roughness={0.25} />
        </mesh>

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
                <meshStandardMaterial
                  color={STUDIO_PBR.cncBillet.color}
                  metalness={STUDIO_PBR.cncBillet.metalness}
                  roughness={STUDIO_PBR.cncBillet.roughness}
                />
              </mesh>
            ))}
          </group>
        ))}

        {/* Two-Piece Cross-Drilled & Slotted Floating Brake Rotor */}
        <group name={`Rotor_${sideName}`} position={[0, 0, -sideSign * 0.085]}>
          <mesh ref={rotorMeshRef} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.22, 0.22, 0.028, 30]} />
            <meshStandardMaterial ref={rotorMatRef} color="#b0b8c4" metalness={0.92} roughness={0.22} />
          </mesh>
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
                <meshStandardMaterial
                  color={STUDIO_PBR.warmBrass.color}
                  metalness={STUDIO_PBR.warmBrass.metalness}
                  roughness={STUDIO_PBR.warmBrass.roughness}
                />
              </mesh>
            </group>
          ))}
        </group>
      </group>
    </group>
  );
}
