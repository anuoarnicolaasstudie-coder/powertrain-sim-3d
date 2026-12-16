import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimState } from '../../types/powertrain';
import { POWERTRAIN_Y, computeVisualOmegas } from '../visualSpeed';
import cadMeta from '../assets/cadMetadata.json';
import { MODEL_SLOTS, type CustomAssetEntry, type HybridModelValidation, type ModelSlotId } from '../assets/modelRegistry';
import { useHybridGltf } from '../assets/useHybridGltf';
import { EvMotorMesh } from './EvMotorMesh';

interface HybridEvMotorProps {
  simStateRef: React.MutableRefObject<SimState>;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  positionX: number;
  peakTorqueNm: number;
  asset?: CustomAssetEntry;
  onReport?: (slot: ModelSlotId, report: HybridModelValidation | null) => void;
}

export function HybridEvMotor({
  simStateRef, timeScale, paused, cutaway, positionX, peakTorqueNm, asset, onReport,
}: HybridEvMotorProps) {
  const isCustom = Boolean(asset?.url);
  const url = asset?.url ?? `${import.meta.env.BASE_URL}${MODEL_SLOTS.ev.defaultPath}`;
  const loaded = useHybridGltf('ev', url, onReport, isCustom);
  const rotorAngleRef = useRef(0);
  const rotorMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);

  const rootScale = isCustom ? (asset?.scale ?? 1) : cadMeta.ev.displayScale;

  useEffect(() => {
    if (!loaded) return;
    const rMats: THREE.MeshStandardMaterial[] = [];
    loaded.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const lower = (obj.name || obj.parent?.name || '').toLowerCase();
      if (lower.includes('evmotor') || lower.includes('invertercover') || lower.includes('housing')) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          std.transparent = cutaway;
          std.opacity = cutaway ? 0.22 : 1;
          std.depthWrite = !cutaway;
          std.needsUpdate = true;
        });
      }
      if (lower.includes('rotor')) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => rMats.push(m as THREE.MeshStandardMaterial));
      }
    });
    rotorMatsRef.current = rMats;
  }, [loaded, cutaway]);

  useFrame((_, rawDelta) => {
    if (!loaded) return;
    const dt = Math.min(rawDelta, 0.05);
    const s = simStateRef.current;
    const { engineVis } = computeVisualOmegas(
      s.engineOmegaRadS, s.gearRatio, s.wheelOmegaRadS, timeScale, paused,
    );

    rotorAngleRef.current = (rotorAngleRef.current + engineVis * dt) % (Math.PI * 200);
    const rotor = loaded.nodes.Rotor;
    if (rotor) rotor.rotation.x = rotorAngleRef.current;

    const loadRatio = Math.min(1, Math.abs(s.engineTorqueNm) / Math.max(1, peakTorqueNm));
    rotorMatsRef.current.forEach((mat) => {
      mat.emissive.setHSL(0.55 - loadRatio * 0.45, 0.85, 0.42);
      mat.emissiveIntensity = 0.2 + loadRatio * 1.1;
    });
  });

  if (!loaded || (loaded.validation && !loaded.validation.valid)) {
    return (
      <EvMotorMesh
        simStateRef={simStateRef} timeScale={timeScale} paused={paused}
        cutaway={cutaway} positionX={positionX} peakTorqueNm={peakTorqueNm}
      />
    );
  }

  return (
    <group position={[positionX, POWERTRAIN_Y + (asset?.offsetY ?? 0), 0]}>
      <primitive object={loaded.scene} scale={rootScale} />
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
