import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PowertrainMode, SimState } from '../../types/powertrain';
import { POWERTRAIN_Y, computeVisualOmegas } from '../visualSpeed';
import { createStudioMaterialProps } from '../materials/pbrPalette';
import { createSpurGearGeometry } from '../geometry/spurGear';
import { GearboxAssembly } from './GearboxAssembly';

interface ProceduralDrivelineCoreProps {
  simStateRef: React.MutableRefObject<SimState>;
  wheelAngleRef: React.MutableRefObject<number>;
  mode: PowertrainMode;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  exploded: boolean;
  gearRatio: number;
}

export function ProceduralDrivelineCore({
  simStateRef,
  wheelAngleRef,
  mode,
  timeScale,
  paused,
  cutaway,
  exploded,
  gearRatio,
}: ProceduralDrivelineCoreProps) {
  const outputShaftAngleRef = useRef(0);
  const gearboxGroupRef = useRef<THREE.Group>(null);
  const driveshaftRef = useRef<THREE.Group>(null);
  const diffGroupRef = useRef<THREE.Group>(null);
  const shaftMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const diffPinionRef = useRef<THREE.Group>(null);
  const diffRingRef = useRef<THREE.Group>(null);

  const diffRingGeo = useMemo(() => createSpurGearGeometry(0.18, 26, 0.05, 0.05), []);
  const diffPinionGeo = useMemo(() => createSpurGearGeometry(0.075, 12, 0.06, 0.025), []);

  useEffect(() => () => diffRingGeo.dispose(), [diffRingGeo]);
  useEffect(() => () => diffPinionGeo.dispose(), [diffPinionGeo]);

  const gearboxTargetX = exploded ? 0.76 : 0.55;
  const shaftTargetX = exploded ? -0.68 : -0.55;
  const axleTargetX = exploded ? -2.25 : -1.75;

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    if (gearboxGroupRef.current) {
      gearboxGroupRef.current.position.x = THREE.MathUtils.damp(gearboxGroupRef.current.position.x, gearboxTargetX, 8, dt);
    }
    if (driveshaftRef.current) {
      driveshaftRef.current.position.x = THREE.MathUtils.damp(driveshaftRef.current.position.x, shaftTargetX, 8, dt);
    }
    if (diffGroupRef.current) {
      diffGroupRef.current.position.x = THREE.MathUtils.damp(diffGroupRef.current.position.x, axleTargetX, 8, dt);
    }

    const s = simStateRef.current;
    const { driveshaftVis } = computeVisualOmegas(
      s.engineOmegaRadS, s.gearRatio, s.wheelOmegaRadS, timeScale, paused,
    );
    const outAngle = (outputShaftAngleRef.current + driveshaftVis * dt) % (Math.PI * 200);
    outputShaftAngleRef.current = outAngle;

    if (driveshaftRef.current) driveshaftRef.current.rotation.x = outAngle;
    if (diffPinionRef.current) diffPinionRef.current.rotation.x = outAngle;
    if (diffRingRef.current) diffRingRef.current.rotation.z = -wheelAngleRef.current;
    if (shaftMatRef.current) {
      shaftMatRef.current.emissiveIntensity = Math.min(1, s.wheelTorqueNm / 2400) * 0.45;
    }
  });

  const castAlum = createStudioMaterialProps('castAluminum');
  const gearSteel = createStudioMaterialProps('carburizedGear');
  const forgedSteel = createStudioMaterialProps('forgedSteel');

  return (
    <>
      <group ref={gearboxGroupRef} position={[gearboxTargetX, POWERTRAIN_Y, 0]}>
        <GearboxAssembly
          simStateRef={simStateRef}
          outputShaftAngleRef={outputShaftAngleRef}
          mode={mode}
          timeScale={timeScale}
          paused={paused}
          cutaway={cutaway}
          gearRatio={gearRatio}
        />
      </group>

      <group ref={driveshaftRef} name="Driveshaft" position={[shaftTargetX, POWERTRAIN_Y, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.044, 0.044, 1.32, 18]} />
          <meshStandardMaterial ref={shaftMatRef} color="#d4d8e0" emissive="#f59e0b" emissiveIntensity={0} metalness={0.88} roughness={0.22} />
        </mesh>
        {[-0.64, 0.64].map((ux, idx) => (
          <mesh key={`ujoint-${idx}`} position={[ux, 0, 0]}>
            <boxGeometry args={[0.1, 0.13, 0.13]} />
            <meshStandardMaterial {...forgedSteel} />
          </mesh>
        ))}
      </group>

      <group ref={diffGroupRef} position={[axleTargetX, POWERTRAIN_Y, 0]}>
        <group name="DiffHousing">
          <mesh castShadow>
            <sphereGeometry args={[0.26, 24, 24]} />
            <meshStandardMaterial {...castAlum} transparent={cutaway} opacity={cutaway ? 0.24 : 0.94} depthWrite={!cutaway} />
          </mesh>
          <mesh position={[-0.22, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.18, 0.2, 0.06, 20]} />
            <meshStandardMaterial {...castAlum} transparent={cutaway} opacity={cutaway ? 0.28 : 0.96} depthWrite={!cutaway} />
          </mesh>
        </group>

        <group ref={diffPinionRef} name="DiffPinion" position={[0.2, 0, 0]}>
          <mesh geometry={diffPinionGeo} rotation={[0, Math.PI / 2, 0]}>
            <meshStandardMaterial {...gearSteel} />
          </mesh>
          <mesh position={[0.17, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.044, 0.044, 0.34, 16]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.22} />
          </mesh>
        </group>

        <group ref={diffRingRef} name="DiffRingCarrier" position={[0, 0, 0.05]}>
          <mesh geometry={diffRingGeo}>
            <meshStandardMaterial {...gearSteel} />
          </mesh>
        </group>
      </group>
    </>
  );
}
