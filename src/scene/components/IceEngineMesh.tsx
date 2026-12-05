import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimState } from '../../types/powertrain';
import { computeVisualOmegas } from '../visualSpeed';
import { createSpurGearGeometry } from '../geometry/spurGear';

interface IceEngineMeshProps {
  simStateRef: React.MutableRefObject<SimState>;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  positionX: number;
}

// Inline-4 180-deg flat-plane crank throws + 720-deg 4-stroke firing order (1-3-4-2)
const CYLINDER_PHASES = [0, Math.PI, Math.PI, 0];
const FIRING_OFFSETS = [0, 3 * Math.PI, Math.PI, 2 * Math.PI];
const CYLINDER_X = [-0.45, -0.15, 0.15, 0.45];
const CRANK_RADIUS = 0.14;
const ROD_LENGTH = 0.38;

export function IceEngineMesh({ simStateRef, timeScale, paused, cutaway, positionX }: IceEngineMeshProps) {
  const crankPhaseRef = useRef(0);
  const crankGroupRef = useRef<THREE.Group>(null);
  const pistonRefs = useRef<(THREE.Group | null)[]>([]);
  const rodRefs = useRef<(THREE.Group | null)[]>([]);
  const flashMatRefs = useRef<(THREE.MeshStandardMaterial | null)[]>([]);

  const flywheelGeo = useMemo(() => createSpurGearGeometry(0.28, 32, 0.055, 0.05), []);
  useEffect(() => () => flywheelGeo.dispose(), [flywheelGeo]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const s = simStateRef.current;
  const { engineVis } = computeVisualOmegas(s.engineOmegaRadS, s.gearRatio, s.wheelOmegaRadS, timeScale, paused);

    crankPhaseRef.current = (crankPhaseRef.current + engineVis * dt) % (Math.PI * 400);
    const theta = crankPhaseRef.current;
    const cycle720 = theta % (Math.PI * 4);
    const firingActive = s.engineTorqueNm > 5;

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
      if (piston) piston.position.y = pistonY;

      const rod = rodRefs.current[i];
      if (rod) {
        rod.position.set(CYLINDER_X[i], (pinY + pistonY) * 0.5, pinZ * 0.5);
        rod.rotation.x = Math.atan2(pinZ, pistonY - pinY);
      }

      // 4-stroke combustion flash just past TDC on power stroke
      const flashMat = flashMatRefs.current[i];
      if (flashMat) {
        const sinceTdc = (cycle720 - FIRING_OFFSETS[i] + Math.PI * 4) % (Math.PI * 4);
        const pulse = firingActive && sinceTdc < 0.75 ? Math.sin((sinceTdc / 0.75) * Math.PI) : 0;
        flashMat.opacity = pulse * 0.85;
        flashMat.emissiveIntensity = pulse * 3.2;
      }
    }
  });

  return (
    <group position={[positionX, 0.45, 0]}>
      {/* Cast aluminum engine block */}
      <mesh position={[0, 0.27, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.34, 0.82, 0.6]} />
        <meshStandardMaterial
          color="#52525b"
          metalness={0.78}
          roughness={0.32}
          transparent={cutaway}
          opacity={cutaway ? 0.18 : 0.92}
          depthWrite={!cutaway}
        />
      </mesh>

      {/* Lower dark oil pan */}
      <mesh position={[0, -0.22, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.26, 0.18, 0.54]} />
        <meshStandardMaterial color="#181b21" metalness={0.65} roughness={0.45} />
      </mesh>

      {/* Ribbed motorsport valve cover + oil filler cap */}
      <group position={[0, 0.74, 0]}>
        <mesh castShadow>
          <boxGeometry args={[1.28, 0.13, 0.48]} />
          <meshStandardMaterial color="#1c1917" metalness={0.5} roughness={0.35} />
        </mesh>
        {[-0.14, 0, 0.14].map((rz, idx) => (
          <mesh key={`rib-${idx}`} position={[0, 0.072, rz]}>
            <boxGeometry args={[1.2, 0.018, 0.03]} />
            <meshStandardMaterial color="#dc2626" metalness={0.55} roughness={0.3} />
          </mesh>
        ))}
        <mesh position={[0.46, 0.09, 0]}>
          <cylinderGeometry args={[0.05, 0.05, 0.04, 16]} />
          <meshStandardMaterial color="#a1a1aa" metalness={0.9} roughness={0.2} />
        </mesh>
      </group>

      {/* 4 Intake runners & plenum (+Z side) */}
      <mesh position={[0, 0.62, 0.44]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.075, 0.075, 1.15, 16]} />
        <meshStandardMaterial color="#71717a" metalness={0.82} roughness={0.28} />
      </mesh>
      {CYLINDER_X.map((cx, idx) => (
        <mesh key={`runner-${idx}`} position={[cx, 0.61, 0.33]} rotation={[0.55, 0, 0]}>
          <cylinderGeometry args={[0.042, 0.042, 0.26, 12]} />
          <meshStandardMaterial color="#a1a1aa" metalness={0.85} roughness={0.24} />
        </mesh>
      ))}

      {/* Cylinder sleeves + TDC combustion flash discs */}
      {CYLINDER_X.map((cx, idx) => (
        <group key={`cyl-${idx}`} position={[cx, 0.34, 0]}>
          <mesh>
            <cylinderGeometry args={[0.115, 0.115, 0.56, 22, 1, true]} />
            <meshStandardMaterial
              color="#71717a"
              metalness={0.82}
              roughness={0.25}
              side={THREE.DoubleSide}
              transparent
              opacity={cutaway ? 0.28 : 0.55}
            />
          </mesh>
          <mesh position={[0, 0.24, 0]}>
            <cylinderGeometry args={[0.098, 0.098, 0.08, 18]} />
            <meshStandardMaterial
              ref={(el) => {
                flashMatRefs.current[idx] = el;
              }}
              color="#fb923c"
              emissive="#f97316"
              emissiveIntensity={0}
              transparent
              opacity={0}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}

      {/* Counterweighted crankshaft & toothed spur-gear flywheel */}
      <group ref={crankGroupRef}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.044, 0.044, 1.5, 18]} />
          <meshStandardMaterial color="#d4d4d8" metalness={0.92} roughness={0.18} />
        </mesh>

        {CYLINDER_X.map((cx, idx) => {
          const offsetAngle = CYLINDER_PHASES[idx];
          const py = CRANK_RADIUS * Math.cos(offsetAngle);
          const pz = CRANK_RADIUS * Math.sin(offsetAngle);
          return (
            <group key={`throw-${idx}`} position={[cx, 0, 0]}>
              <mesh position={[0, py * 0.5, pz * 0.5]} rotation={[offsetAngle, 0, 0]}>
                <boxGeometry args={[0.055, CRANK_RADIUS, 0.085]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.88} roughness={0.22} />
              </mesh>
              {/* Counterweight opposite crankpin */}
              <mesh position={[0, -py * 0.55, -pz * 0.55]} rotation={[offsetAngle, 0, 0]}>
                <boxGeometry args={[0.06, 0.11, 0.13]} />
                <meshStandardMaterial color="#3f3f46" metalness={0.85} roughness={0.32} />
              </mesh>
              <mesh position={[0, py, pz]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.032, 0.032, 0.085, 14]} />
                <meshStandardMaterial color="#f59e0b" metalness={0.85} roughness={0.22} />
              </mesh>
            </group>
          );
        })}

        {/* Toothed flywheel */}
        <mesh
          geometry={flywheelGeo}
          position={[-0.72, 0, 0]}
          rotation={[0, Math.PI / 2, 0]}
          castShadow
        >
          <meshStandardMaterial color="#52525b" metalness={0.88} roughness={0.26} />
        </mesh>
      </group>

      {/* Ringed aluminum pistons & I-beam connecting rods */}
      {CYLINDER_X.map((cx, idx) => (
        <group key={`piston-asm-${idx}`}>
          <group
            ref={(el) => {
              pistonRefs.current[idx] = el;
            }}
            position={[cx, 0.45, 0]}
          >
            <mesh castShadow>
              <cylinderGeometry args={[0.1, 0.1, 0.145, 22]} />
              <meshStandardMaterial color="#e4e4e7" metalness={0.9} roughness={0.18} />
            </mesh>
            {[0.042, 0.018].map((ry, rIdx) => (
              <mesh key={`ring-${rIdx}`} position={[0, ry, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.101, 0.0055, 8, 22]} />
                <meshStandardMaterial color="#27272a" metalness={0.8} roughness={0.3} />
              </mesh>
            ))}
            <mesh position={[0, -0.025, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.022, 0.022, 0.16, 12]} />
              <meshStandardMaterial color="#a1a1aa" metalness={0.9} roughness={0.2} />
            </mesh>
          </group>

          <group
            ref={(el) => {
              rodRefs.current[idx] = el;
            }}
            position={[cx, 0.22, 0]}
          >
            <mesh>
              <boxGeometry args={[0.032, ROD_LENGTH, 0.04]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.88} roughness={0.22} />
            </mesh>
            <mesh position={[0, -ROD_LENGTH * 0.45, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.048, 0.048, 0.046, 14]} />
              <meshStandardMaterial color="#64748b" metalness={0.85} roughness={0.28} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}
