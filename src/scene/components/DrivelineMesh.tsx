import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PowertrainMode, SimState } from '../../types/powertrain';
import { POWERTRAIN_Y, computeVisualOmegas } from '../visualSpeed';
import type { CustomAssetEntry, HybridModelValidation, ModelSlotId } from '../assets/modelRegistry';
import { createSpurGearGeometry } from '../geometry/spurGear';
import { GearboxAssembly } from './GearboxAssembly';
import { HybridWheelPair } from './HybridWheelAssembly';

interface DrivelineMeshProps {
  simStateRef: React.MutableRefObject<SimState>;
  mode: PowertrainMode;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  exploded: boolean;
  gearRatio: number;
  wheelAsset?: CustomAssetEntry;
  onAssetReport?: (slot: ModelSlotId, report: HybridModelValidation | null) => void;
}

export function DrivelineMesh({
  simStateRef, mode, timeScale, paused, cutaway, exploded, gearRatio, wheelAsset, onAssetReport,
}: DrivelineMeshProps) {
  const outputShaftAngleRef = useRef(0);
  const wheelAngleRef = useRef(0);

  const driveshaftRef = useRef<THREE.Group>(null);
  const shaftMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const diffPinionRef = useRef<THREE.Group>(null);
  const diffRingRef = useRef<THREE.Group>(null);
  const halfShaftGroupRef = useRef<THREE.Group>(null);

  const fTractGroupRef = useRef<THREE.Group>(null);
  const fTractShaftRef = useRef<THREE.Mesh>(null);
  const fTractHeadRef = useRef<THREE.Mesh>(null);
  const fTractShaftMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const fTractHeadMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const fResGroupRef = useRef<THREE.Group>(null);
  const fResShaftRef = useRef<THREE.Mesh>(null);
  const fResHeadRef = useRef<THREE.Mesh>(null);

  const diffRingGeo = useMemo(() => createSpurGearGeometry(0.18, 26, 0.05, 0.05), []);
  const diffPinionGeo = useMemo(() => createSpurGearGeometry(0.075, 12, 0.06, 0.025), []);

  useEffect(() => () => diffRingGeo.dispose(), [diffRingGeo]);
  useEffect(() => () => diffPinionGeo.dispose(), [diffPinionGeo]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const s = simStateRef.current;
    const { wheelVis } = computeVisualOmegas(
      s.engineOmegaRadS, s.gearRatio, s.wheelOmegaRadS, timeScale, paused,
    );

    wheelAngleRef.current = (wheelAngleRef.current + wheelVis * dt) % (Math.PI * 200);

    const outAngle = outputShaftAngleRef.current;
    if (driveshaftRef.current) driveshaftRef.current.rotation.x = outAngle;
    if (diffPinionRef.current) diffPinionRef.current.rotation.x = outAngle;
    if (diffRingRef.current) diffRingRef.current.rotation.z = -wheelAngleRef.current;
    if (halfShaftGroupRef.current) halfShaftGroupRef.current.rotation.z = -wheelAngleRef.current;

    if (shaftMatRef.current) {
      shaftMatRef.current.emissiveIntensity = Math.min(1, s.wheelTorqueNm / 2400) * 0.45;
    }

    // Scale arrow shafts independently; flip F_t direction (-X) and tint cyan during regen/engine braking
    const rawFt = s.forces.tractiveForceN;
    const fT = Math.abs(rawFt);
    if (fTractGroupRef.current && fTractShaftRef.current && fTractHeadRef.current) {
      fTractGroupRef.current.visible = fT > 5;
      const dir = rawFt >= 0 ? 1 : -1;
      const len = Math.min(2.1, Math.max(0.32, fT / 2600));
      fTractGroupRef.current.position.x = (exploded ? -2.25 : -1.75) + dir * 0.35;
      fTractGroupRef.current.rotation.y = dir > 0 ? 0 : Math.PI;
      fTractShaftRef.current.scale.set(1, len, 1);
      fTractShaftRef.current.position.x = len * 0.5;
      fTractHeadRef.current.position.x = len + 0.12;
      if (fTractShaftMatRef.current && fTractHeadMatRef.current) {
        const braking = rawFt < -5;
        fTractShaftMatRef.current.color.set(braking ? '#4c98b9' : '#03904a');
        fTractShaftMatRef.current.emissive.set(braking ? '#2c6b86' : '#026332');
        fTractHeadMatRef.current.color.set(braking ? '#67b7d9' : '#10b981');
        fTractHeadMatRef.current.emissive.set(braking ? '#4c98b9' : '#03904a');
      }
    }

    const fR = Math.abs(s.forces.totalResistanceN);
    if (fResGroupRef.current && fResShaftRef.current && fResHeadRef.current) {
      fResGroupRef.current.visible = fR > 5;
      const len = Math.min(2.1, Math.max(0.32, fR / 2600));
      fResShaftRef.current.scale.set(1, len, 1);
      fResShaftRef.current.position.x = -len * 0.5;
      fResHeadRef.current.position.x = -(len + 0.12);
    }
  });

  const gearboxX = exploded ? 0.72 : 0.55;
  const shaftX = exploded ? -0.68 : -0.55;
  const axleX = exploded ? -2.25 : -1.75;

  return (
    <>
      <GearboxAssembly
        simStateRef={simStateRef}
        outputShaftAngleRef={outputShaftAngleRef}
        mode={mode}
        timeScale={timeScale}
        paused={paused}
        cutaway={cutaway}
        gearRatio={gearRatio}
        positionX={gearboxX}
      />

      {/* Coaxial Driveshaft with U-joint yokes */}
      <group ref={driveshaftRef} name="Driveshaft" position={[shaftX, POWERTRAIN_Y, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.044, 0.044, 1.32, 18]} />
          <meshStandardMaterial
            ref={shaftMatRef}
            color="#d4d8e0"
            emissive="#f59e0b"
            emissiveIntensity={0}
            metalness={0.88}
            roughness={0.22}
          />
        </mesh>
        {[-0.64, 0.64].map((ux, idx) => (
          <mesh key={`ujoint-${idx}`} position={[ux, 0, 0]}>
            <boxGeometry args={[0.1, 0.13, 0.13]} />
            <meshStandardMaterial color="#64748b" metalness={0.84} roughness={0.26} />
          </mesh>
        ))}
        <mesh position={[0, 0.046, 0]}>
          <boxGeometry args={[1.15, 0.012, 0.025]} />
          <meshStandardMaterial color="#10b981" />
        </mesh>
      </group>

      {/* Rear differential housing, pinion + ring gear, axial half-shafts & wheels */}
      <group position={[axleX, POWERTRAIN_Y, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.26, 24, 24]} />
          <meshStandardMaterial
            color="#5c6675"
            metalness={0.78}
            roughness={0.3}
            transparent={cutaway}
            opacity={cutaway ? 0.24 : 0.94}
            depthWrite={!cutaway}
          />
        </mesh>
        {/* Integrated bolted rear diff cover (cutaway-aware, never floating) */}
        <mesh position={[-0.22, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.18, 0.2, 0.06, 20]} />
          <meshStandardMaterial
            color="#4b5563"
            metalness={0.8}
            roughness={0.3}
            transparent={cutaway}
            opacity={cutaway ? 0.28 : 0.96}
            depthWrite={!cutaway}
          />
        </mesh>

        <group ref={diffPinionRef} name="DiffPinion" position={[0.2, 0, 0]}>
          <mesh geometry={diffPinionGeo} rotation={[0, Math.PI / 2, 0]}>
            <meshStandardMaterial color="#38bdf8" metalness={0.86} roughness={0.22} />
          </mesh>
          {/* Pinion input shaft & companion flange bridging cleanly to driveshaft yoke */}
          <mesh position={[0.17, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.044, 0.044, 0.34, 16]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.22} />
          </mesh>
          <mesh position={[0.32, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.085, 0.085, 0.04, 16]} />
            <meshStandardMaterial color="#64748b" metalness={0.85} roughness={0.26} />
          </mesh>
        </group>

        <group ref={diffRingRef} name="DiffRing" position={[0, 0, 0.05]}>
          <mesh geometry={diffRingGeo}>
            <meshStandardMaterial color="#fbbf24" metalness={0.86} roughness={0.24} />
          </mesh>
        </group>

        <group ref={halfShaftGroupRef}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.044, 0.044, 2.02, 18]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.22} />
          </mesh>
          <mesh position={[0.045, 0, 0]}>
            <boxGeometry args={[0.01, 0.012, 1.56]} />
            <meshStandardMaterial color="#38bdf8" metalness={0.7} roughness={0.28} />
          </mesh>
        </group>

        <HybridWheelPair
          wheelAngleRef={wheelAngleRef}
          asset={wheelAsset}
          onReport={onAssetReport}
        />
      </group>

      {/* Non-distorting 3D force vectors (F_t flips -X during regen/engine braking) */}
      <group ref={fTractGroupRef} position={[axleX + 0.35, POWERTRAIN_Y + 0.72, 0]}>
        <mesh ref={fTractShaftRef} rotation={[0, 0, -Math.PI / 2]}>
          <cylinderGeometry args={[0.032, 0.038, 1.0, 14]} />
          <meshStandardMaterial
            ref={fTractShaftMatRef}
            color="#03904a"
            emissive="#026332"
            emissiveIntensity={0.5}
          />
        </mesh>
        <mesh ref={fTractHeadRef} rotation={[0, 0, -Math.PI / 2]}>
          <coneGeometry args={[0.095, 0.24, 16]} />
          <meshStandardMaterial
            ref={fTractHeadMatRef}
            color="#10b981"
            emissive="#03904a"
            emissiveIntensity={0.6}
          />
        </mesh>
      </group>

      <group ref={fResGroupRef} position={[axleX - 0.35, POWERTRAIN_Y + 0.9, 0]}>
        <mesh ref={fResShaftRef} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.032, 0.038, 1.0, 14]} />
          <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={0.55} />
        </mesh>
        <mesh ref={fResHeadRef} rotation={[0, 0, Math.PI / 2]}>
          <coneGeometry args={[0.095, 0.24, 16]} />
          <meshStandardMaterial color="#f87171" emissive="#ef4444" emissiveIntensity={0.65} />
        </mesh>
      </group>
    </>
  );
}
