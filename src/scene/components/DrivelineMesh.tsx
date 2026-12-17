import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PowertrainMode, SimState } from '../../types/powertrain';
import { POWERTRAIN_Y, computeVisualOmegas } from '../visualSpeed';
import type { CustomAssetEntry, HybridModelValidation, ModelSlotId } from '../assets/modelRegistry';
import { HybridGearboxAssembly } from './HybridGearboxAssembly';
import { HybridWheelPair } from './HybridWheelAssembly';
import { ProceduralDrivelineCore } from './ProceduralDrivelineCore';

interface DrivelineMeshProps {
  simStateRef: React.MutableRefObject<SimState>;
  wheelAngleRef?: React.MutableRefObject<number>;
  mode: PowertrainMode;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  exploded: boolean;
  gearRatio: number;
  discTempC?: number;
  gearboxAsset?: CustomAssetEntry;
  wheelAsset?: CustomAssetEntry;
  onAssetReport?: (slot: ModelSlotId, report: HybridModelValidation | null) => void;
}

export function DrivelineMesh({
  simStateRef,
  wheelAngleRef: externalWheelAngleRef,
  mode,
  timeScale,
  paused,
  cutaway,
  exploded,
  gearRatio,
  discTempC,
  gearboxAsset,
  wheelAsset,
  onAssetReport,
}: DrivelineMeshProps) {
  const internalWheelAngleRef = useRef(0);
  const wheelAngleRef = externalWheelAngleRef ?? internalWheelAngleRef;
  const axleGroupRef = useRef<THREE.Group>(null);
  const halfShaftGroupRef = useRef<THREE.Group>(null);

  const fTractGroupRef = useRef<THREE.Group>(null);
  const fTractShaftRef = useRef<THREE.Mesh>(null);
  const fTractHeadRef = useRef<THREE.Mesh>(null);
  const fTractShaftMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const fTractHeadMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const fResGroupRef = useRef<THREE.Group>(null);
  const fResShaftRef = useRef<THREE.Mesh>(null);
  const fResHeadRef = useRef<THREE.Mesh>(null);

  const axleTargetX = exploded ? -2.25 : -1.75;

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    if (axleGroupRef.current) {
      axleGroupRef.current.position.x = THREE.MathUtils.damp(axleGroupRef.current.position.x, axleTargetX, 8, dt);
    }

    const s = simStateRef.current;
    const { wheelVis } = computeVisualOmegas(
      s.engineOmegaRadS, s.gearRatio, s.wheelOmegaRadS, timeScale, paused,
    );
    wheelAngleRef.current = (wheelAngleRef.current + wheelVis * dt) % (Math.PI * 200);

    if (halfShaftGroupRef.current) halfShaftGroupRef.current.rotation.z = -wheelAngleRef.current;

    const rawFt = s.forces.tractiveForceN;
    const fT = Math.abs(rawFt);
    if (fTractGroupRef.current && fTractShaftRef.current && fTractHeadRef.current) {
      fTractGroupRef.current.visible = fT > 5;
      const dir = rawFt >= 0 ? 1 : -1;
      const len = Math.min(2.1, Math.max(0.32, fT / 2600));
      fTractGroupRef.current.position.x = dir * 0.35;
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

  return (
    <>
      <HybridGearboxAssembly
        simStateRef={simStateRef}
        wheelAngleRef={wheelAngleRef}
        mode={mode}
        timeScale={timeScale}
        paused={paused}
        cutaway={cutaway}
        exploded={exploded}
        asset={gearboxAsset}
        onReport={onAssetReport}
        fallback={
          <ProceduralDrivelineCore
            simStateRef={simStateRef}
            wheelAngleRef={wheelAngleRef}
            mode={mode}
            timeScale={timeScale}
            paused={paused}
            cutaway={cutaway}
            exploded={exploded}
            gearRatio={gearRatio}
          />
        }
      />

      <group ref={axleGroupRef} position={[axleTargetX, POWERTRAIN_Y, 0]}>
        <group ref={halfShaftGroupRef}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.044, 0.044, 2.02, 18]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.22} />
          </mesh>
        </group>

        <HybridWheelPair
          simStateRef={simStateRef}
          wheelAngleRef={wheelAngleRef}
          discTempC={discTempC}
          asset={wheelAsset}
          onReport={onAssetReport}
        />

        <group ref={fTractGroupRef} position={[0.35, 0.72, 0]}>
          <mesh ref={fTractShaftRef} rotation={[0, 0, -Math.PI / 2]}>
            <cylinderGeometry args={[0.032, 0.038, 1.0, 14]} />
            <meshStandardMaterial ref={fTractShaftMatRef} color="#03904a" emissive="#026332" emissiveIntensity={0.5} />
          </mesh>
          <mesh ref={fTractHeadRef} rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[0.095, 0.24, 16]} />
            <meshStandardMaterial ref={fTractHeadMatRef} color="#10b981" emissive="#03904a" emissiveIntensity={0.6} />
          </mesh>
        </group>

        <group ref={fResGroupRef} position={[-0.35, 0.9, 0]}>
          <mesh ref={fResShaftRef} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.032, 0.038, 1.0, 14]} />
            <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={0.55} />
          </mesh>
          <mesh ref={fResHeadRef} rotation={[0, 0, Math.PI / 2]}>
            <coneGeometry args={[0.095, 0.24, 16]} />
            <meshStandardMaterial color="#f87171" emissive="#ef4444" emissiveIntensity={0.65} />
          </mesh>
        </group>
      </group>
    </>
  );
}
