import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimState } from '../../types/powertrain';
import { POWERTRAIN_Y, computeVisualOmegas } from '../visualSpeed';
import cadMeta from '../assets/cadMetadata.json';
import {
  MODEL_SLOTS,
  type CustomAssetEntry,
  type HybridModelValidation,
  type ModelSlotId,
} from '../assets/modelRegistry';
import { useHybridGltf } from '../assets/useHybridGltf';
import { prepareLoadedSceneMaterials } from '../materials/materialTuning';
import { EvMotorMesh } from './EvMotorMesh';
import { StatorFluxField, type StatorFluxFieldHandle } from './ev/StatorFluxField';

interface HybridEvMotorProps {
  simStateRef: React.MutableRefObject<SimState>;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  targetX: number;
  peakTorqueNm: number;
  asset?: CustomAssetEntry;
  onReport?: (slot: ModelSlotId, report: HybridModelValidation | null) => void;
}

export function HybridEvMotor({
  simStateRef,
  timeScale,
  paused,
  cutaway,
  targetX,
  peakTorqueNm,
  asset,
  onReport,
}: HybridEvMotorProps) {
  const rootRef = useRef<THREE.Group>(null);
  const isCustom = Boolean(asset?.url);
  const url = asset?.url ?? `${import.meta.env.BASE_URL}${MODEL_SLOTS.ev.defaultPath}`;
  const loaded = useHybridGltf('ev', url, onReport, isCustom);
  const rotorAngleRef = useRef(0);
  const fluxRef = useRef<StatorFluxFieldHandle>(null);

  const rootScale = isCustom ? (asset?.scale ?? 1) : cadMeta.ev.displayScale;

  useEffect(() => {
    if (!loaded) return;
    prepareLoadedSceneMaterials(loaded.scene);
    loaded.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const lower = (obj.name || obj.parent?.name || '').toLowerCase();
      if (
        lower.includes('evmotor') ||
        lower.includes('invertercover') ||
        lower.includes('housing') ||
        lower.includes('statorcore')
      ) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          std.transparent = cutaway;
          std.opacity = cutaway ? (lower.includes('statorcore') ? 0.24 : 0.18) : 1;
          std.depthWrite = !cutaway;
          std.needsUpdate = true;
        });
      }
    });
  }, [loaded, cutaway]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    if (rootRef.current) {
      rootRef.current.position.x = THREE.MathUtils.damp(rootRef.current.position.x, targetX, 8, dt);
    }
    if (!loaded) return;

    const s = simStateRef.current;
    const { engineVis } = computeVisualOmegas(
      s.engineOmegaRadS, s.gearRatio, s.wheelOmegaRadS, timeScale, paused,
    );

    rotorAngleRef.current = (rotorAngleRef.current + engineVis * dt) % (Math.PI * 200);
    const rotor = loaded.nodes.Rotor;
    if (rotor) rotor.rotation.x = rotorAngleRef.current;
    fluxRef.current?.update(rotorAngleRef.current, s.engineTorqueNm, peakTorqueNm);
  });

  if (!loaded || (loaded.validation && !loaded.validation.valid)) {
    return (
      <EvMotorMesh
        simStateRef={simStateRef}
        timeScale={timeScale}
        paused={paused}
        cutaway={cutaway}
        targetX={targetX}
        peakTorqueNm={peakTorqueNm}
      />
    );
  }

  const fluxRadiusM = (cadMeta.ev.rotorOdMm * 0.5 + 3.0) * 0.001;

  return (
    <group ref={rootRef} position={[targetX, POWERTRAIN_Y + (asset?.offsetY ?? 0), 0]}>
      <primitive object={loaded.scene} scale={rootScale} />
      {!isCustom && (
        <group scale={rootScale}>
          <StatorFluxField ref={fluxRef} radius={fluxRadiusM} length={0.185} poles={cadMeta.ev.poleCount} />
        </group>
      )}
      <mesh position={[0, -POWERTRAIN_Y + 0.015, 0]} receiveShadow>
        <boxGeometry args={[0.96, 0.03, 0.74]} />
        <meshStandardMaterial color="#202020" metalness={0.68} roughness={0.44} />
      </mesh>
      {[-0.28, 0.28].map((mx, idx) => (
        <mesh key={`evstand-${idx}`} position={[mx, -0.57, 0]} castShadow>
          <boxGeometry args={[0.12, 0.18, 0.56]} />
          <meshStandardMaterial color="#303030" metalness={0.75} roughness={0.38} />
        </mesh>
      ))}
    </group>
  );
}
