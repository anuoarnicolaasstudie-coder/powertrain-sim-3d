import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimState } from '../../types/powertrain';
import { computeVisualOmegas } from '../visualSpeed';

interface EvMotorMeshProps {
  simStateRef: React.MutableRefObject<SimState>;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  positionX: number;
  peakTorqueNm: number;
}

export function EvMotorMesh({
  simStateRef,
  timeScale,
  paused,
  cutaway,
  positionX,
  peakTorqueNm,
}: EvMotorMeshProps) {
  const rotorAngleRef = useRef(0);
  const rotorGroupRef = useRef<THREE.Group>(null);
  const rotorMatRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const s = simStateRef.current;
    const { engineVis } = computeVisualOmegas(
      s.engineOmegaRadS,
      s.gearRatio,
      s.wheelOmegaRadS,
      timeScale,
      paused,
    );

    rotorAngleRef.current = (rotorAngleRef.current + engineVis * dt) % (Math.PI * 200);
    if (rotorGroupRef.current) {
      rotorGroupRef.current.rotation.x = rotorAngleRef.current;
    }

    if (rotorMatRef.current) {
      const loadRatio = Math.min(1, s.engineTorqueNm / Math.max(1, peakTorqueNm));
      // Shift from cool cyan at zero load to warm amber/orange under peak torque
      rotorMatRef.current.emissive.setHSL(0.55 - loadRatio * 0.48, 0.9, 0.45);
      rotorMatRef.current.emissiveIntensity = 0.25 + loadRatio * 1.15;
    }
  });

  return (
    <group position={[positionX, 0.45, 0]}>
      {/* Ribbed outer stator housing */}
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[0.38, 0.38, 0.98, 28]} />
        <meshStandardMaterial
          color="#1e293b"
          metalness={0.7}
          roughness={0.3}
          transparent={cutaway}
          opacity={cutaway ? 0.28 : 0.92}
          depthWrite={!cutaway}
        />
      </mesh>

      {/* Cooling fins */}
      {[-0.36, -0.18, 0, 0.18, 0.36].map((fx, idx) => (
        <mesh key={`fin-${idx}`} position={[fx, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.42, 0.42, 0.03, 28]} />
          <meshStandardMaterial
            color="#334155"
            metalness={0.75}
            roughness={0.3}
            transparent={cutaway}
            opacity={cutaway ? 0.35 : 0.9}
          />
        </mesh>
      ))}

      {/* Copper stator end windings */}
      {[-0.44, 0.44].map((wx, idx) => (
        <mesh key={`coil-${idx}`} position={[wx, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.28, 0.055, 12, 24]} />
          <meshStandardMaterial color="#d97706" metalness={0.85} roughness={0.25} />
        </mesh>
      ))}

      {/* Spinning rotor core & magnet bars */}
      <group ref={rotorGroupRef}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.21, 0.21, 0.82, 24]} />
          <meshStandardMaterial
            ref={rotorMatRef}
            color="#0ea5e9"
            emissive="#0284c7"
            emissiveIntensity={0.4}
            metalness={0.75}
            roughness={0.25}
          />
        </mesh>
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const angle = (i * Math.PI) / 3;
          return (
            <mesh
              key={`bar-${i}`}
              position={[0, 0.215 * Math.cos(angle), 0.215 * Math.sin(angle)]}
              rotation={[angle, 0, 0]}
            >
              <boxGeometry args={[0.78, 0.035, 0.05]} />
              <meshStandardMaterial color="#f8fafc" metalness={0.8} roughness={0.2} />
            </mesh>
          );
        })}

        {/* Output shaft */}
        <mesh position={[-0.6, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.055, 0.055, 0.45, 16]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
        </mesh>
      </group>
    </group>
  );
}
