import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimState } from '../../types/powertrain';
import { POWERTRAIN_Y, computeVisualOmegas } from '../visualSpeed';
import { createStudioMaterialProps } from '../materials/pbrPalette';
import { StatorFluxField, type StatorFluxFieldHandle } from './ev/StatorFluxField';

interface EvMotorMeshProps {
  simStateRef: React.MutableRefObject<SimState>;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  targetX: number;
  peakTorqueNm: number;
}

const HAIRPIN_ANGLES = Array.from({ length: 24 }, (_, i) => (i * Math.PI * 2) / 24);
const MAGNET_POLES = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i * Math.PI) / 4);
const BOLT_ANGLES = Array.from({ length: 8 }, (_, i) => (i * Math.PI * 2) / 8);

export function EvMotorMesh({
  simStateRef,
  timeScale,
  paused,
  cutaway,
  targetX,
  peakTorqueNm,
}: EvMotorMeshProps) {
  const rootRef = useRef<THREE.Group>(null);
  const rotorAngleRef = useRef(0);
  const rotorGroupRef = useRef<THREE.Group>(null);
  const fluxRef = useRef<StatorFluxFieldHandle>(null);

  const hvCableGeos = useMemo(() => {
    const c1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.32, 0.49, 0.14),
      new THREE.Vector3(0.45, 0.43, 0.28),
      new THREE.Vector3(0.34, 0.24, 0.42),
      new THREE.Vector3(0.19, 0.14, 0.4),
    ]);
    const c2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.32, 0.49, -0.14),
      new THREE.Vector3(0.45, 0.43, -0.28),
      new THREE.Vector3(0.34, 0.24, -0.42),
      new THREE.Vector3(0.19, 0.14, -0.4),
    ]);
    return [
      new THREE.TubeGeometry(c1, 22, 0.024, 10, false),
      new THREE.TubeGeometry(c2, 22, 0.024, 10, false),
    ];
  }, []);

  useEffect(() => () => hvCableGeos.forEach((g) => g.dispose()), [hvCableGeos]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    if (rootRef.current) {
      rootRef.current.position.x = THREE.MathUtils.damp(rootRef.current.position.x, targetX, 8, dt);
    }
    const s = simStateRef.current;
    const { engineVis } = computeVisualOmegas(
      s.engineOmegaRadS, s.gearRatio, s.wheelOmegaRadS, timeScale, paused,
    );

    rotorAngleRef.current = (rotorAngleRef.current + engineVis * dt) % (Math.PI * 200);
    if (rotorGroupRef.current) rotorGroupRef.current.rotation.x = rotorAngleRef.current;
    fluxRef.current?.update(rotorAngleRef.current, s.engineTorqueNm, peakTorqueNm);
  });

  const castAlum = createStudioMaterialProps('castAluminum');
  const copper = createStudioMaterialProps('brushedCopper');
  const siSteel = createStudioMaterialProps('siliconSteel');
  const magnet = createStudioMaterialProps('brightMagnet');
  const hvOrange = createStudioMaterialProps('safetyOrangeHv');
  const pcb = createStudioMaterialProps('pcbGreen');

  return (
    <group ref={rootRef} name="EvMotor" position={[targetX, POWERTRAIN_Y, 0]}>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[0.38, 0.38, 1.0, 32]} />
        <meshStandardMaterial {...castAlum} transparent={cutaway} opacity={cutaway ? 0.2 : 0.94} depthWrite={!cutaway} />
      </mesh>
      {[-0.38, -0.25, -0.12, 0, 0.12, 0.25, 0.38].map((fx, idx) => (
        <mesh key={`fin-${idx}`} position={[fx, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.425, 0.425, 0.02, 32]} />
          <meshStandardMaterial color="#697380" metalness={0.82} roughness={0.32} transparent={cutaway} opacity={cutaway ? 0.26 : 0.94} />
        </mesh>
      ))}

      {[-0.51, 0.51].map((ex, eIdx) => (
        <group key={`endbell-${eIdx}`} position={[ex, 0, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.37, 0.33, 0.06, 28]} />
            <meshStandardMaterial {...castAlum} transparent={cutaway && eIdx === 0} opacity={cutaway && eIdx === 0 ? 0.32 : 0.96} />
          </mesh>
          {BOLT_ANGLES.map((a, bIdx) => (
            <mesh key={`ebolt-${bIdx}`} position={[eIdx === 1 ? 0.032 : -0.032, 0.31 * Math.cos(a), 0.31 * Math.sin(a)]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.012, 0.012, 0.02, 6]} />
              <meshStandardMaterial color="#d4d8e0" metalness={0.9} roughness={0.2} />
            </mesh>
          ))}
        </group>
      ))}

      {[-0.28, 0.28].map((bx, idx) => (
        <mesh key={`mount-${idx}`} position={[bx, -0.52, 0]} receiveShadow>
          <boxGeometry args={[0.14, 0.3, 0.62]} />
          <meshStandardMaterial color="#2a2f3a" metalness={0.72} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, -POWERTRAIN_Y + 0.015, 0]} receiveShadow>
        <boxGeometry args={[0.96, 0.03, 0.74]} />
        <meshStandardMaterial color="#202020" metalness={0.68} roughness={0.44} />
      </mesh>

      <group name="InverterCover" position={[0, 0.52, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.7, 0.22, 0.46]} />
          <meshStandardMaterial {...castAlum} transparent={cutaway} opacity={cutaway ? 0.24 : 0.96} depthWrite={!cutaway} />
        </mesh>
        <group name="InverterInternals">
          <mesh position={[-0.14, -0.02, 0]}>
            <boxGeometry args={[0.26, 0.08, 0.28]} />
            <meshStandardMaterial color="#202020" metalness={0.5} roughness={0.35} />
          </mesh>
          <mesh position={[-0.14, 0.035, 0]}>
            <boxGeometry args={[0.24, 0.014, 0.26]} />
            <meshStandardMaterial {...pcb} />
          </mesh>
          {[-0.12, 0, 0.12].map((cz, idx) => (
            <mesh key={`cap-${idx}`} position={[0.16, -0.01, cz]}>
              <cylinderGeometry args={[0.045, 0.045, 0.13, 16]} />
              <meshStandardMaterial color="#4c98b9" metalness={0.7} roughness={0.26} />
            </mesh>
          ))}
          {[-0.08, 0, 0.08].map((bz, idx) => (
            <mesh key={`bus-${idx}`} position={[0.08, 0.055, bz]}>
              <boxGeometry args={[0.56, 0.012, 0.026]} />
              <meshStandardMaterial {...copper} />
            </mesh>
          ))}
        </group>
        <mesh position={[0, 0.115, 0.16]}>
          <boxGeometry args={[0.2, 0.01, 0.05]} />
          <meshStandardMaterial {...hvOrange} />
        </mesh>
      </group>

      <group name="HvCables">
        {hvCableGeos.map((geo, idx) => (
          <mesh key={`hv-${idx}`} geometry={geo} castShadow>
            <meshStandardMaterial {...hvOrange} />
          </mesh>
        ))}
      </group>

      <mesh name="StatorCore" rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.32, 0.32, 0.72, 36, 1, true]} />
        <meshStandardMaterial {...siSteel} side={THREE.DoubleSide} transparent={cutaway} opacity={cutaway ? 0.24 : 0.9} depthWrite={!cutaway} />
      </mesh>
      <group name="CopperHairpins">
        {[-0.43, 0.43].map((wx, endIdx) => (
          <group key={`hp-end-${endIdx}`} position={[wx, 0, 0]}>
            {HAIRPIN_ANGLES.map((a, segIdx) => (
              <mesh key={`hp-${segIdx}`} position={[0, 0.285 * Math.cos(a), 0.285 * Math.sin(a)]} rotation={[a + 0.32, 0, 0.22]}>
                <boxGeometry args={[0.085, 0.022, 0.04]} />
                <meshStandardMaterial {...copper} />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      <StatorFluxField ref={fluxRef} radius={0.25} length={0.68} poles={8} />

      <group ref={rotorGroupRef} name="Rotor">
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.215, 0.215, 0.84, 28]} />
          <meshStandardMaterial {...siSteel} />
        </mesh>
        <group name="RotorMagnets">
          {MAGNET_POLES.map((a, idx) => (
            <group key={`pole-${idx}`} rotation={[a, 0, 0]}>
              <mesh position={[0, 0.21, 0.028]} rotation={[0.42, 0, 0]}>
                <boxGeometry args={[0.8, 0.018, 0.045]} />
                <meshStandardMaterial {...magnet} />
              </mesh>
              <mesh position={[0, 0.21, -0.028]} rotation={[-0.42, 0, 0]}>
                <boxGeometry args={[0.8, 0.018, 0.045]} />
                <meshStandardMaterial {...magnet} />
              </mesh>
            </group>
          ))}
        </group>
        <mesh position={[-0.62, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.055, 0.055, 0.48, 18]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.18} />
        </mesh>
      </group>
    </group>
  );
}
