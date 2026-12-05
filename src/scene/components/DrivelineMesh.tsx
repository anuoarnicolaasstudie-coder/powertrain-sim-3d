import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimState } from '../../types/powertrain';
import { computeVisualOmegas } from '../visualSpeed';

interface DrivelineMeshProps {
  simStateRef: React.MutableRefObject<SimState>;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  exploded: boolean;
  gearRatio: number;
}

function WheelAssembly({ zPos }: { zPos: number }) {
  return (
    <group position={[0, 0, zPos]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.45, 0.45, 0.24, 28]} />
        <meshStandardMaterial color="#18181b" roughness={0.85} metalness={0.1} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.28, 0.28, 0.25, 20]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.25} />
      </mesh>
      {[0, 1, 2, 3, 4].map((spoke) => (
        <mesh
          key={`spoke-${spoke}`}
          rotation={[0, 0, (spoke * Math.PI * 2) / 5]}
          position={[0, 0, zPos > 0 ? 0.126 : -0.126]}
        >
          <boxGeometry args={[0.05, 0.48, 0.02]} />
          <meshStandardMaterial color="#38bdf8" metalness={0.7} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

export function DrivelineMesh({
  simStateRef,
  timeScale,
  paused,
  cutaway,
  exploded,
  gearRatio,
}: DrivelineMeshProps) {
  const inAngleRef = useRef(0);
  const outAngleRef = useRef(0);
  const wheelAngleRef = useRef(0);

  const inputGearRef = useRef<THREE.Group>(null);
  const outputGearRef = useRef<THREE.Group>(null);
  const driveshaftRef = useRef<THREE.Group>(null);
  const axleGroupRef = useRef<THREE.Group>(null);
  const tractiveArrowRef = useRef<THREE.Group>(null);
  const resistArrowRef = useRef<THREE.Group>(null);

  // Visually scale meshing gear pair radii based on active gear ratio
  const inputRadius = Math.max(0.11, Math.min(0.24, 0.28 / Math.sqrt(Math.max(0.5, gearRatio))));
  const outputRadius = Math.max(0.14, Math.min(0.32, inputRadius * Math.sqrt(Math.max(0.5, gearRatio))));

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const s = simStateRef.current;
    const { engineVis, driveshaftVis, wheelVis } = computeVisualOmegas(
      s.engineOmegaRadS,
      s.gearRatio,
      s.wheelOmegaRadS,
      timeScale,
      paused,
    );

    inAngleRef.current = (inAngleRef.current + engineVis * dt) % (Math.PI * 200);
    outAngleRef.current = (outAngleRef.current + driveshaftVis * dt) % (Math.PI * 200);
    wheelAngleRef.current = (wheelAngleRef.current + wheelVis * dt) % (Math.PI * 200);

    if (inputGearRef.current) inputGearRef.current.rotation.x = inAngleRef.current;
    if (outputGearRef.current) outputGearRef.current.rotation.x = -outAngleRef.current;
    if (driveshaftRef.current) driveshaftRef.current.rotation.x = outAngleRef.current;
    if (axleGroupRef.current) axleGroupRef.current.rotation.z = -wheelAngleRef.current;

    const fTractScale = Math.min(2.6, Math.max(0.12, Math.abs(s.forces.tractiveForceN) / 3200));
    const fResScale = Math.min(2.6, Math.max(0.12, Math.abs(s.forces.totalResistanceN) / 3200));
    if (tractiveArrowRef.current) {
      tractiveArrowRef.current.scale.set(fTractScale, 1, 1);
      tractiveArrowRef.current.visible = Math.abs(s.forces.tractiveForceN) > 5;
    }
    if (resistArrowRef.current) {
      resistArrowRef.current.scale.set(fResScale, 1, 1);
      resistArrowRef.current.visible = Math.abs(s.forces.totalResistanceN) > 5;
    }
  });

  const gearboxX = exploded ? 0.8 : 0.55;
  const shaftX = exploded ? -0.8 : -0.55;
  const axleX = exploded ? -2.5 : -1.75;

  return (
    <>
      {/* Gearbox */}
      <group position={[gearboxX, 0.45, 0]}>
        <mesh position={[0, -0.1, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.85, 0.72, 0.68]} />
          <meshStandardMaterial
            color="#334155"
            metalness={0.65}
            roughness={0.35}
            transparent={cutaway}
            opacity={cutaway ? 0.2 : 0.85}
            depthWrite={!cutaway}
          />
        </mesh>

        {/* Input gear (engine speed) */}
        <group ref={inputGearRef} position={[0, 0, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[inputRadius, inputRadius, 0.14, 18]} />
            <meshStandardMaterial color="#38bdf8" metalness={0.8} roughness={0.25} />
          </mesh>
          <mesh position={[0, inputRadius * 0.75, 0]}>
            <boxGeometry args={[0.16, 0.04, 0.04]} />
            <meshStandardMaterial color="#f8fafc" />
          </mesh>
        </group>

        {/* Output countershaft gear */}
        <group ref={outputGearRef} position={[0, -(inputRadius + outputRadius), 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[outputRadius, outputRadius, 0.14, 22]} />
            <meshStandardMaterial color="#fbbf24" metalness={0.8} roughness={0.25} />
          </mesh>
          <mesh position={[0, outputRadius * 0.75, 0]}>
            <boxGeometry args={[0.16, 0.04, 0.04]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
        </group>
      </group>

      {/* Driveshaft */}
      <group ref={driveshaftRef} position={[shaftX, 0.45, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.045, 0.045, 1.32, 16]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.046, 0]}>
          <boxGeometry args={[1.2, 0.015, 0.03]} />
          <meshStandardMaterial color="#22c55e" />
        </mesh>
      </group>

      {/* Rear differential & driven wheels */}
      <group position={[axleX, 0.45, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.24, 20, 20]} />
          <meshStandardMaterial
            color="#475569"
            metalness={0.75}
            roughness={0.3}
            transparent={cutaway}
            opacity={cutaway ? 0.35 : 0.95}
          />
        </mesh>

        <group ref={axleGroupRef}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.045, 0.045, 2.05, 16]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.25} />
          </mesh>
          <WheelAssembly zPos={1.0} />
          <WheelAssembly zPos={-1.0} />
        </group>
      </group>

      {/* 3D Force Vectors (+X = forward tractive, -X = opposing resistance) */}
      <group ref={tractiveArrowRef} position={[axleX + 0.5, 1.25, 0]}>
        <mesh position={[0.5, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <cylinderGeometry args={[0.045, 0.045, 1.0, 12]} />
          <meshStandardMaterial color="#22c55e" emissive="#16a34a" emissiveIntensity={0.4} />
        </mesh>
        <mesh position={[1.12, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <coneGeometry args={[0.12, 0.28, 16]} />
          <meshStandardMaterial color="#4ade80" emissive="#16a34a" emissiveIntensity={0.5} />
        </mesh>
      </group>

      <group ref={resistArrowRef} position={[axleX - 0.5, 1.25, 0]}>
        <mesh position={[-0.5, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.045, 0.045, 1.0, 12]} />
          <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={0.4} />
        </mesh>
        <mesh position={[-1.12, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <coneGeometry args={[0.12, 0.28, 16]} />
          <meshStandardMaterial color="#f87171" emissive="#dc2626" emissiveIntensity={0.5} />
        </mesh>
      </group>
    </>
  );
}
