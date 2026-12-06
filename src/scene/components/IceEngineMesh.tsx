import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimState } from '../../types/powertrain';
import { POWERTRAIN_Y, computeVisualOmegas } from '../visualSpeed';
import { createSpurGearGeometry } from '../geometry/spurGear';
import { createConRodGeometry, createCrankWebGeometry } from '../geometry/engineParts';
import { IceBlockAndHead } from './ice/IceBlockAndHead';
import { IceValvetrain } from './ice/IceValvetrain';
import { IceManifolds } from './ice/IceManifolds';
import { IceTimingDrive } from './ice/IceTimingDrive';

interface IceEngineMeshProps {
  simStateRef: React.MutableRefObject<SimState>;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  positionX: number;
  throttle?: number;
}

// Inline-4 180-deg flat-plane crank throws + 720-deg 4-stroke firing order (1-3-4-2)
const CYLINDER_PHASES = [0, Math.PI, Math.PI, 0];
const FIRING_OFFSETS = [0, 3 * Math.PI, Math.PI, 2 * Math.PI];
const CYLINDER_X = [-0.45, -0.15, 0.15, 0.45];
const CRANK_RADIUS = 0.14;
const ROD_LENGTH = 0.38;

export function IceEngineMesh({
  simStateRef, timeScale, paused, cutaway, positionX, throttle = 0.35,
}: IceEngineMeshProps) {
  const crankPhaseRef = useRef(0);
  const crankGroupRef = useRef<THREE.Group>(null);
  const pistonRefs = useRef<(THREE.Group | null)[]>([]);
  const rodRefs = useRef<(THREE.Group | null)[]>([]);
  const gasMatRefs = useRef<(THREE.MeshStandardMaterial | null)[]>([]);

  const geos = useMemo(() => ({
    flywheel: createSpurGearGeometry(0.28, 34, 0.052, 0.05),
    crankWeb: createCrankWebGeometry(CRANK_RADIUS),
    conRod: createConRodGeometry(ROD_LENGTH),
  }), []);

  useEffect(() => () => { geos.flywheel.dispose(); geos.crankWeb.dispose(); geos.conRod.dispose(); }, [geos]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const s = simStateRef.current;
    const { engineVis } = computeVisualOmegas(
      s.engineOmegaRadS, s.gearRatio, s.wheelOmegaRadS, timeScale, paused,
    );

    crankPhaseRef.current = (crankPhaseRef.current + engineVis * dt) % (Math.PI * 400);
    const theta = crankPhaseRef.current;
    const cycle720 = theta % (Math.PI * 4);
    const firingActive = s.engineTorqueNm > 5;

    if (crankGroupRef.current) crankGroupRef.current.rotation.x = theta;

    for (let i = 0; i < 4; i += 1) {
      const phi = theta + CYLINDER_PHASES[i];
      const pinY = CRANK_RADIUS * Math.cos(phi);
      const pinZ = CRANK_RADIUS * Math.sin(phi);
      const pistonY = pinY + Math.sqrt(Math.max(0.001, ROD_LENGTH * ROD_LENGTH - pinZ * pinZ));

      const piston = pistonRefs.current[i];
      if (piston) piston.position.y = pistonY;

      const rod = rodRefs.current[i];
      if (rod) {
        rod.position.set(CYLINDER_X[i], (pinY + pistonY) * 0.5, pinZ * 0.5);
        rod.rotation.x = -Math.atan2(pinZ, pistonY - pinY);
      }

      // 3-phase 4-stroke gas visualization (Power flame, Exhaust glow, Intake mist)
      const gasMat = gasMatRefs.current[i];
      if (gasMat) {
        const sinceFire = (cycle720 - FIRING_OFFSETS[i] + Math.PI * 4) % (Math.PI * 4);
        if (firingActive && sinceFire < 0.85) {
          const p = Math.sin((sinceFire / 0.85) * Math.PI);
          gasMat.color.set('#fb923c'); gasMat.emissive.set('#f97316');
          gasMat.opacity = p * 0.85; gasMat.emissiveIntensity = p * 3.4;
        } else if (sinceFire >= Math.PI * 2 && sinceFire <= Math.PI * 3) {
          const p = Math.sin(sinceFire - Math.PI * 2);
          gasMat.color.set('#38bdf8'); gasMat.emissive.set('#0284c7');
          gasMat.opacity = p * 0.28; gasMat.emissiveIntensity = p * 0.8;
        } else if (sinceFire >= Math.PI && sinceFire <= Math.PI * 2) {
          const p = Math.sin(sinceFire - Math.PI);
          gasMat.color.set('#9a3412'); gasMat.emissive.set('#7c2d12');
          gasMat.opacity = p * 0.24; gasMat.emissiveIntensity = p * 0.6;
        } else {
          gasMat.opacity = 0; gasMat.emissiveIntensity = 0;
        }
      }
    }
  });

  return (
    <group name="IceEngine" position={[positionX, POWERTRAIN_Y, 0]}>
      <IceBlockAndHead cutaway={cutaway} cylinderX={CYLINDER_X} />
      <IceValvetrain
        crankPhaseRef={crankPhaseRef}
        simStateRef={simStateRef}
        cylinderX={CYLINDER_X}
        firingOffsets={FIRING_OFFSETS}
      />
      <IceManifolds cylinderX={CYLINDER_X} throttle={throttle} />
      <IceTimingDrive crankPhaseRef={crankPhaseRef} />

      {/* Honed Cylinder Liners & 4-Stroke Combustion/Gas Charge Zones */}
      {CYLINDER_X.map((cx, idx) => (
        <group key={`cyl-${idx}`} position={[cx, 0.37, 0]}>
          <mesh>
            <cylinderGeometry args={[0.114, 0.114, 0.5, 24, 1, true]} />
            <meshStandardMaterial
              color="#94a3b8"
              metalness={0.86}
              roughness={0.22}
              side={THREE.DoubleSide}
              transparent
              opacity={cutaway ? 0.22 : 0.6}
            />
          </mesh>
          <mesh position={[0, 0.21, 0]}>
            <cylinderGeometry args={[0.098, 0.098, 0.085, 18]} />
            <meshStandardMaterial
              ref={(el) => {
                gasMatRefs.current[idx] = el;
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

      {/* Forged Counterweighted Crankshaft, Toothed Flywheel & Rosso Clutch Cover */}
      <group ref={crankGroupRef} name="Crankshaft">
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.044, 0.044, 1.48, 18]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.18} />
        </mesh>

        {CYLINDER_X.map((cx, idx) => {
          const offsetAngle = CYLINDER_PHASES[idx];
          const py = CRANK_RADIUS * Math.cos(offsetAngle);
          const pz = CRANK_RADIUS * Math.sin(offsetAngle);
          return (
            <group key={`throw-${idx}`} position={[cx, 0, 0]}>
              {[-0.046, 0.046].map((wx, wIdx) => (
                <mesh
                  key={`web-${wIdx}`}
                  geometry={geos.crankWeb}
                  position={[wx, 0, 0]}
                  rotation={[offsetAngle, Math.PI / 2, 0]}
                  castShadow
                >
                  <meshStandardMaterial color="#64748b" metalness={0.88} roughness={0.26} />
                </mesh>
              ))}
              <mesh position={[0, py, pz]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.032, 0.032, 0.072, 16]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.14} />
              </mesh>
            </group>
          );
        })}

        {/* Stepped Toothed Flywheel + Bolted Rosso Corsa Clutch Pressure Plate */}
        <group name="Flywheel" position={[-0.72, 0, 0]}>
          <mesh geometry={geos.flywheel} rotation={[0, Math.PI / 2, 0]} castShadow>
            <meshStandardMaterial color="#71717a" metalness={0.88} roughness={0.26} />
          </mesh>
          <mesh position={[-0.04, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.21, 0.23, 0.045, 24]} />
            <meshStandardMaterial color="#da291c" metalness={0.62} roughness={0.32} />
          </mesh>
        </group>
      </group>

      {/* 4 Sculpted Forged Pistons (3 Ring Lands + Valve Reliefs) & H-Beam Connecting Rods */}
      {CYLINDER_X.map((cx, idx) => (
        <group key={`piston-asm-${idx}`}>
          <group
            name={`Piston_${idx + 1}`}
            ref={(el) => {
              pistonRefs.current[idx] = el;
            }}
            position={[cx, 0.45, 0]}
          >
            {/* Upper crown & ring belt */}
            <mesh position={[0, 0.035, 0]} castShadow>
              <cylinderGeometry args={[0.099, 0.099, 0.075, 24]} />
              <meshStandardMaterial color="#e5e7eb" metalness={0.9} roughness={0.18} />
            </mesh>
            {/* Cutaway skirt cheeks (revealing wrist pin from side) */}
            {[-0.068, 0.068].map((sz, sIdx) => (
              <mesh key={`skirt-${sIdx}`} position={[0, -0.025, sz]}>
                <boxGeometry args={[0.11, 0.07, 0.038]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.86} roughness={0.22} />
              </mesh>
            ))}
            {/* 3 Piston Rings (Top Compression, 2nd Scraper, Bronze Oil Ring) */}
            {[
              [0.056, '#262626'],
              [0.038, '#3f3f46'],
              [0.02, '#c49a52'],
            ].map(([ry, col], rIdx) => (
              <mesh key={`ring-${rIdx}`} position={[0, ry as number, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.101, 0.0045, 8, 24]} />
                <meshStandardMaterial color={col as string} metalness={0.82} roughness={0.26} />
              </mesh>
            ))}
            {/* Steel wrist pin */}
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.02, 0.02, 0.165, 14]} />
              <meshStandardMaterial color="#f1f5f9" metalness={0.94} roughness={0.16} />
            </mesh>
          </group>

          <group
            name={`ConRod_${idx + 1}`}
            ref={(el) => {
              rodRefs.current[idx] = el;
            }}
            position={[cx, 0.22, 0]}
          >
            <mesh geometry={geos.conRod} rotation={[0, Math.PI / 2, 0]} castShadow>
              <meshStandardMaterial color="#b0b8c4" metalness={0.9} roughness={0.2} />
            </mesh>
            {/* Dual Hex Rod Bolts on Big-End Cap */}
            {[-0.044, 0.044].map((bz, bIdx) => (
              <mesh key={`bolt-${bIdx}`} position={[0, -ROD_LENGTH * 0.5 - 0.01, bz]}>
                <cylinderGeometry args={[0.008, 0.008, 0.068, 6]} />
                <meshStandardMaterial color="#f59e0b" metalness={0.88} roughness={0.22} />
              </mesh>
            ))}
          </group>
        </group>
      ))}
    </group>
  );
}
