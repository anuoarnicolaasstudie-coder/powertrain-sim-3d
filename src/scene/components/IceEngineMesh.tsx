import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimState } from '../../types/powertrain';
import { computeVisualOmegas } from '../visualSpeed';

interface IceEngineMeshProps {
  simStateRef: React.MutableRefObject<SimState>;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  positionX: number;
}

// Inline-4 180-degree flat-plane firing phase offsets (1-3-4-2)
const CYLINDER_PHASES = [0, Math.PI, Math.PI, 0];
const CYLINDER_X = [-0.45, -0.15, 0.15, 0.45];
const CRANK_RADIUS = 0.14;
const ROD_LENGTH = 0.38;

export function IceEngineMesh({
  simStateRef,
  timeScale,
  paused,
  cutaway,
  positionX,
}: IceEngineMeshProps) {
  const crankPhaseRef = useRef(0);
  const crankGroupRef = useRef<THREE.Group>(null);
  const pistonRefs = useRef<(THREE.Mesh | null)[]>([]);
  const rodRefs = useRef<(THREE.Mesh | null)[]>([]);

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

    crankPhaseRef.current = (crankPhaseRef.current + engineVis * dt) % (Math.PI * 200);
    const theta = crankPhaseRef.current;

    if (crankGroupRef.current) {
      crankGroupRef.current.rotation.x = theta;
    }

    for (let i = 0; i < 4; i += 1) {
      const phi = theta + CYLINDER_PHASES[i];
      const pinY = CRANK_RADIUS * Math.cos(phi);
      const pinZ = CRANK_RADIUS * Math.sin(phi);
      const pistonY =
        pinY + Math.sqrt(Math.max(0.001, ROD_LENGTH * ROD_LENGTH - pinZ * pinZ));

      const piston = pistonRefs.current[i];
      if (piston) {
        piston.position.y = pistonY;
      }

      const rod = rodRefs.current[i];
      if (rod) {
        rod.position.set(CYLINDER_X[i], (pinY + pistonY) * 0.5, pinZ * 0.5);
        rod.rotation.x = Math.atan2(pinZ, pistonY - pinY);
      }
    }
  });

  return (
    <group position={[positionX, 0.45, 0]}>
      {/* Engine block outer shell */}
      <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.32, 0.86, 0.62]} />
        <meshStandardMaterial
          color="#334155"
          metalness={0.6}
          roughness={0.35}
          transparent={cutaway}
          opacity={cutaway ? 0.22 : 0.85}
          depthWrite={!cutaway}
        />
      </mesh>

      {/* Cylinder sleeves */}
      {CYLINDER_X.map((cx, idx) => (
        <mesh key={`sleeve-${idx}`} position={[cx, 0.34, 0]}>
          <cylinderGeometry args={[0.115, 0.115, 0.56, 20, 1, true]} />
          <meshStandardMaterial
            color="#64748b"
            metalness={0.7}
            roughness={0.3}
            side={THREE.DoubleSide}
            transparent
            opacity={cutaway ? 0.32 : 0.55}
          />
        </mesh>
      ))}

      {/* Rotating crankshaft & flywheel */}
      <group ref={crankGroupRef}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.045, 0.045, 1.48, 16]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
        </mesh>

        {CYLINDER_X.map((cx, idx) => {
          const offsetAngle = CYLINDER_PHASES[idx];
          const py = CRANK_RADIUS * Math.cos(offsetAngle);
          const pz = CRANK_RADIUS * Math.sin(offsetAngle);
          return (
            <group key={`throw-${idx}`} position={[cx, 0, 0]}>
              <mesh position={[0, py * 0.5, pz * 0.5]} rotation={[offsetAngle, 0, 0]}>
                <boxGeometry args={[0.05, CRANK_RADIUS, 0.08]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.25} />
              </mesh>
              <mesh position={[0, py, pz]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.032, 0.032, 0.08, 12]} />
                <meshStandardMaterial color="#f59e0b" metalness={0.75} roughness={0.3} />
              </mesh>
            </group>
          );
        })}

        {/* Rear flywheel */}
        <mesh position={[-0.72, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.28, 0.28, 0.07, 24]} />
          <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.25} />
        </mesh>
        <mesh position={[-0.75, 0.19, 0]}>
          <boxGeometry args={[0.03, 0.1, 0.06]} />
          <meshStandardMaterial color="#38bdf8" />
        </mesh>
      </group>

      {/* Pistons & connecting rods */}
      {CYLINDER_X.map((cx, idx) => (
        <group key={`piston-asm-${idx}`}>
          <mesh
            ref={(el) => {
              pistonRefs.current[idx] = el;
            }}
            position={[cx, 0.45, 0]}
            castShadow
          >
            <cylinderGeometry args={[0.1, 0.1, 0.15, 20]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.2} />
          </mesh>
          <mesh
            ref={(el) => {
              rodRefs.current[idx] = el;
            }}
            position={[cx, 0.22, 0]}
          >
            <boxGeometry args={[0.038, ROD_LENGTH, 0.042]} />
            <meshStandardMaterial color="#38bdf8" metalness={0.6} roughness={0.3} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
