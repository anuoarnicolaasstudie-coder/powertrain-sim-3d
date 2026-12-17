import { forwardRef, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';

interface StatorFluxFieldProps {
  radius: number;
  length: number;
  poles?: number;
}

export interface StatorFluxFieldHandle {
  update: (rotorAngle: number, torqueNm: number, peakTorqueNm: number) => void;
}

const DRIVE_LOW = new THREE.Color('#38bdf8');
const DRIVE_HIGH = new THREE.Color('#f59e0b');
const REGEN_COLOR = new THREE.Color('#4c98b9');

export const StatorFluxField = forwardRef<StatorFluxFieldHandle, StatorFluxFieldProps>(
  ({ radius, length, poles = 8 }, ref) => {
    const groupRef = useRef<THREE.Group>(null);
    const matRefs = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
    const angles = Array.from({ length: poles }, (_, i) => (i * Math.PI * 2) / poles);

    useImperativeHandle(ref, () => ({
      update(rotorAngle: number, torqueNm: number, peakTorqueNm: number) {
        if (groupRef.current) {
          groupRef.current.rotation.x = rotorAngle;
        }
        const load = Math.min(1, Math.abs(torqueNm) / Math.max(1, peakTorqueNm));
        const isRegen = torqueNm < -5;

        matRefs.current.forEach((mat, idx) => {
          if (!mat) return;
          const poleFactor = idx % 2 === 0 ? 1 : 0.72;
          if (isRegen) {
            mat.color.copy(REGEN_COLOR);
            mat.emissive.copy(REGEN_COLOR);
          } else {
            mat.color.copy(DRIVE_LOW).lerp(DRIVE_HIGH, load * 0.78);
            mat.emissive.copy(DRIVE_LOW).lerp(DRIVE_HIGH, load * 0.85);
          }
          mat.opacity = (0.18 + load * 0.56) * poleFactor;
          mat.emissiveIntensity = (0.7 + load * 3.1) * poleFactor;
        });
      },
    }));

    return (
      <group ref={groupRef} name="StatorFluxGlow">
        {angles.map((angle, idx) => (
          <mesh
            key={`flux-${idx}`}
            position={[0, radius * Math.cos(angle), radius * Math.sin(angle)]}
            rotation={[angle, 0, 0]}
          >
            <boxGeometry args={[length, radius * 0.08, radius * 0.34]} />
            <meshStandardMaterial
              ref={(el) => {
                matRefs.current[idx] = el;
              }}
              color="#38bdf8"
              emissive="#38bdf8"
              emissiveIntensity={0.4}
              transparent
              opacity={0.12}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        ))}
      </group>
    );
  },
);

StatorFluxField.displayName = 'StatorFluxField';
