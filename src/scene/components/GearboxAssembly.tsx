import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PowertrainMode, SimState } from '../../types/powertrain';
import { POWERTRAIN_Y, computeVisualOmegas } from '../visualSpeed';
import { createSpurGearGeometry } from '../geometry/spurGear';

interface GearboxAssemblyProps {
  simStateRef: React.MutableRefObject<SimState>;
  outputShaftAngleRef: React.MutableRefObject<number>;
  mode: PowertrainMode;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  gearRatio: number;
  positionX: number;
}

const STAND_BASE_Y = -POWERTRAIN_Y + 0.015;

export function GearboxAssembly({
  simStateRef, outputShaftAngleRef, mode, timeScale, paused, cutaway, gearRatio, positionX,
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
  const isIce = mode === 'ICE';

  return (
    <group position={[positionX, POWERTRAIN_Y, 0]}>
      {/* Properly oriented tapered bellhousing (wide flange 0.34 on +X flywheel side, narrow 0.25 on -X) */}
      <mesh position={[0.45, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.25, 0.34, 0.26, 24]} />
        <meshStandardMaterial
          color="#6e7785"
          metalness={0.76}
          roughness={0.32}
          transparent={cutaway}
          opacity={cutaway ? 0.2 : 0.96}
          depthWrite={!cutaway}
        />
      </mesh>
      {/* Contoured Cast Transmission Case + Tapered Tailshaft Housing */}
      <mesh position={[-0.02, -0.11, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.84, 0.9, 0.62]} />
        <meshStandardMaterial
          color="#5c6675"
          metalness={0.74}
          roughness={0.34}
          transparent={cutaway}
          opacity={cutaway ? 0.16 : 0.94}
          depthWrite={!cutaway}
        />
      </mesh>
      <mesh position={[-0.53, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.14, 0.24, 0.22, 20]} />
        <meshStandardMaterial
          color="#64748b"
          metalness={0.76}
          roughness={0.32}
          transparent={cutaway}
          opacity={cutaway ? 0.24 : 0.94}
          depthWrite={!cutaway}
        />
      </mesh>
      {/* Top Shift Tower (ICE only) & External Structural Ribs */}
      {isIce && (
        <mesh position={[-0.04, 0.39, 0]}>
          <boxGeometry args={[0.34, 0.1, 0.26]} />
          <meshStandardMaterial color="#4b5563" metalness={0.78} roughness={0.32} />
        </mesh>
      )}
      {[-0.24, 0, 0.24].map((rx, idx) => (
        <mesh key={`grib-${idx}`} position={[rx, -0.11, 0]}>
          <boxGeometry args={[0.026, 0.88, 0.65]} />
          <meshStandardMaterial
            color="#7c8594"
            metalness={0.76}
            roughness={0.32}
            transparent={cutaway}
            opacity={cutaway ? 0.25 : 0.95}
          />
        </mesh>
      ))}

      {/* Internal Bearing Plates + Ball-Bearing Races */}
      {[-0.36, 0.34].map((px, idx) => (
        <group key={`plate-${idx}`} position={[px, -0.18, 0]}>
          <mesh>
            <boxGeometry args={[0.038, 0.68, 0.44]} />
            <meshStandardMaterial
              color="#71717a"
              metalness={0.8}
              roughness={0.3}
              transparent={cutaway}
              opacity={cutaway ? 0.38 : 0.95}
            />
          </mesh>
          <mesh position={[0, 0.18, 0]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.062, 0.015, 10, 20]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.18} />
          </mesh>
          <mesh position={[0, -spec.spacingY + 0.18, 0]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.058, 0.015, 10, 20]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.18} />
          </mesh>
        </group>
      ))}

      {/* Synchronizer Hub Sleeve, Brass Blocker Rings & C-Shaped Selector Fork (ICE only) */}
      {isIce && (
        <group position={[0, 0, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.088, 0.088, 0.09, 18]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.88} roughness={0.22} />
          </mesh>
          {[-0.055, 0.055].map((sx, idx) => (
            <mesh key={`synchro-${idx}`} position={[sx, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[0.074, 0.012, 8, 20]} />
              <meshStandardMaterial color="#d4a048" metalness={0.9} roughness={0.22} />
            </mesh>
          ))}
          {/* C-shaped selector fork embracing synchro groove */}
          <mesh position={[0, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.098, 0.014, 8, 16, Math.PI * 1.15]} />
            <meshStandardMaterial color="#da291c" metalness={0.62} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.21, 0]}>
            <boxGeometry args={[0.028, 0.22, 0.036]} />
            <meshStandardMaterial color="#da291c" metalness={0.62} roughness={0.3} />
          </mesh>
        </group>
      )}

      {/* Grounded Transmission Mount Pedestal */}
      <group>
        <mesh position={[-0.02, STAND_BASE_Y, 0]} receiveShadow>
          <boxGeometry args={[0.64, 0.03, 0.56]} />
          <meshStandardMaterial color="#202020" metalness={0.68} roughness={0.44} />
        </mesh>
        <mesh position={[-0.02, STAND_BASE_Y + 0.015 + standLegH * 0.5, 0]} castShadow>
          <boxGeometry args={[0.24, standLegH, 0.28]} />
          <meshStandardMaterial color="#363c48" metalness={0.75} roughness={0.38} />
        </mesh>
      </group>

      {/* Stage 1 Input Shaft & Gear (shaft reaches flywheel / motor output hub with zero gap) */}
      <group ref={inputGearRef} name="InputGear" position={[0.16, 0, 0]}>
        <mesh geometry={spec.inGeo} rotation={[0, Math.PI / 2, 0]} castShadow>
          <meshStandardMaterial color="#4c98b9" metalness={0.86} roughness={0.22} />
        </mesh>
        <mesh position={[0.20, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.04, 0.04, 0.54, 16]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.2} />
        </mesh>
      </group>

      {/* Countershaft (Layshaft) */}
      <group ref={countershaftRef} name="Countershaft" position={[0, -spec.spacingY, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.038, 0.038, 0.72, 16]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh geometry={spec.counter1Geo} position={[0.16, 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <meshStandardMaterial color="#f59e0b" metalness={0.86} roughness={0.22} />
        </mesh>
        <mesh geometry={spec.counter2Geo} position={[-0.16, 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <meshStandardMaterial color="#fbbf24" metalness={0.86} roughness={0.22} />
        </mesh>
      </group>

      {/* Stage 2 Coaxial Output Gear & Shaft */}
      <group ref={outputGearRef} name="OutputGear" position={[-0.16, 0, 0]}>
        <mesh geometry={spec.outGeo} rotation={[0, Math.PI / 2, 0]} castShadow>
          <meshStandardMaterial color="#03904a" metalness={0.82} roughness={0.24} />
        </mesh>
        <mesh position={[-0.14, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.042, 0.042, 0.38, 16]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.2} />
        </mesh>
      </group>
    </group>
  );
}
