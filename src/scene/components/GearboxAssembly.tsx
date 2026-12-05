import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimState } from '../../types/powertrain';
import { POWERTRAIN_Y, computeVisualOmegas } from '../visualSpeed';
import { createSpurGearGeometry } from '../geometry/spurGear';

interface GearboxAssemblyProps {
  simStateRef: React.MutableRefObject<SimState>;
  outputShaftAngleRef: React.MutableRefObject<number>;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  gearRatio: number;
  positionX: number;
}

const STAND_BASE_Y = -POWERTRAIN_Y + 0.015;

export function GearboxAssembly({
  simStateRef,
  outputShaftAngleRef,
  timeScale,
  paused,
  cutaway,
  gearRatio,
  positionX,
}: GearboxAssemblyProps) {
  const inAngleRef = useRef(0);
  const counterAngleRef = useRef(0);

  const inputGearRef = useRef<THREE.Group>(null);
  const countershaftRef = useRef<THREE.Group>(null);
  const outputGearRef = useRef<THREE.Group>(null);

  const spec = useMemo(() => {
    const stageRatio = Math.sqrt(Math.max(0.64, Math.min(3.8, gearRatio)));
    const centerDist = 0.38;
    const rSmall = centerDist / (1 + stageRatio);
    const rLarge = centerDist - rSmall;
    const zSmall = Math.max(12, Math.min(30, Math.round(rSmall * 98)));
    const zLarge = Math.max(12, Math.min(42, Math.round(zSmall * stageRatio)));

    return {
      zSmall,
      zLarge,
      spacingY: rSmall + rLarge + 0.014,
      inGeo: createSpurGearGeometry(rSmall, zSmall, 0.095, 0.042),
      counter1Geo: createSpurGearGeometry(rLarge, zLarge, 0.095, 0.042),
      counter2Geo: createSpurGearGeometry(rSmall, zSmall, 0.095, 0.042),
      outGeo: createSpurGearGeometry(rLarge, zLarge, 0.095, 0.042),
    };
  }, [gearRatio]);

  useEffect(() => {
    const { inGeo, counter1Geo, counter2Geo, outGeo } = spec;
    return () => {
      inGeo.dispose();
      counter1Geo.dispose();
      counter2Geo.dispose();
      outGeo.dispose();
    };
  }, [spec]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const s = simStateRef.current;
    const { engineVis } = computeVisualOmegas(
      s.engineOmegaRadS, s.gearRatio, s.wheelOmegaRadS, timeScale, paused,
    );

    const stageMeshRatio = spec.zSmall / spec.zLarge;
    inAngleRef.current = (inAngleRef.current + engineVis * dt) % (Math.PI * 200);
    counterAngleRef.current =
      (counterAngleRef.current + engineVis * stageMeshRatio * dt) % (Math.PI * 200);
    outputShaftAngleRef.current =
      (outputShaftAngleRef.current + engineVis * stageMeshRatio * stageMeshRatio * dt) %
      (Math.PI * 200);

    if (inputGearRef.current) inputGearRef.current.rotation.x = inAngleRef.current;
    if (countershaftRef.current) {
      countershaftRef.current.rotation.x = -(counterAngleRef.current + Math.PI / spec.zLarge);
    }
    if (outputGearRef.current) {
      outputGearRef.current.rotation.x = outputShaftAngleRef.current + Math.PI / spec.zLarge;
    }
  });

  const standLegH = POWERTRAIN_Y - 0.56;

  return (
    <group position={[positionX, POWERTRAIN_Y, 0]}>
      {/* Tapered bellhousing fully enclosing engine flywheel to gearbox face */}
      <mesh position={[0.51, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.36, 0.27, 0.44, 24]} />
        <meshStandardMaterial
          color="#64748b"
          metalness={0.75}
          roughness={0.32}
          transparent={cutaway}
          opacity={cutaway ? 0.24 : 0.96}
          depthWrite={!cutaway}
        />
      </mesh>
      {/* Main transmission casing (tall enough to fully enclose largest output gear) */}
      <mesh position={[-0.02, -0.11, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.84, 0.9, 0.64]} />
        <meshStandardMaterial
          color="#525b6a"
          metalness={0.72}
          roughness={0.34}
          transparent={cutaway}
          opacity={cutaway ? 0.2 : 0.94}
          depthWrite={!cutaway}
        />
      </mesh>

      {/* Machined bearing end-plates supporting input, countershaft & output shafts */}
      {[-0.36, 0.34].map((px, idx) => (
        <group key={`plate-${idx}`} position={[px, -0.18, 0]}>
          <mesh>
            <boxGeometry args={[0.04, 0.68, 0.44]} />
            <meshStandardMaterial
              color="#71717a"
              metalness={0.8}
              roughness={0.3}
              transparent={cutaway}
              opacity={cutaway ? 0.42 : 0.95}
            />
          </mesh>
          <mesh position={[0, -spec.spacingY + 0.18, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.068, 0.068, 0.06, 16]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.88} roughness={0.22} />
          </mesh>
        </group>
      ))}

      {/* Grounded transmission mount pedestal flush on y = 0 */}
      <group>
        <mesh position={[-0.02, STAND_BASE_Y, 0]} receiveShadow>
          <boxGeometry args={[0.64, 0.03, 0.56]} />
          <meshStandardMaterial color="#1f242d" metalness={0.68} roughness={0.44} />
        </mesh>
        <mesh position={[-0.02, STAND_BASE_Y + 0.015 + standLegH * 0.5, 0]} castShadow>
          <boxGeometry args={[0.24, standLegH, 0.28]} />
          <meshStandardMaterial color="#363c48" metalness={0.75} roughness={0.38} />
        </mesh>
      </group>

      {/* Stage 1 Input Shaft & Gear */}
      <group ref={inputGearRef} name="InputGear" position={[0.16, 0, 0]}>
        <mesh geometry={spec.inGeo} rotation={[0, Math.PI / 2, 0]} castShadow>
          <meshStandardMaterial color="#38bdf8" metalness={0.84} roughness={0.22} />
        </mesh>
        <mesh position={[0.12, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.04, 0.04, 0.36, 16]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.2} />
        </mesh>
      </group>

      {/* Countershaft (Layshaft at y = -spacingY) */}
      <group ref={countershaftRef} name="Countershaft" position={[0, -spec.spacingY, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.038, 0.038, 0.72, 16]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh geometry={spec.counter1Geo} position={[0.16, 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <meshStandardMaterial color="#f59e0b" metalness={0.84} roughness={0.22} />
        </mesh>
        <mesh geometry={spec.counter2Geo} position={[-0.16, 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <meshStandardMaterial color="#fbbf24" metalness={0.84} roughness={0.22} />
        </mesh>
      </group>

      {/* Stage 2 Coaxial Output Gear & Shaft */}
      <group ref={outputGearRef} name="OutputGear" position={[-0.16, 0, 0]}>
        <mesh geometry={spec.outGeo} rotation={[0, Math.PI / 2, 0]} castShadow>
          <meshStandardMaterial color="#34d399" metalness={0.84} roughness={0.22} />
        </mesh>
        <mesh position={[-0.14, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.042, 0.042, 0.38, 16]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.2} />
        </mesh>
      </group>
    </group>
  );
}
