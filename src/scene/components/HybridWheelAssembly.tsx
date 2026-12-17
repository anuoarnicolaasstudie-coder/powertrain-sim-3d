import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimState } from '../../types/powertrain';
import cadMeta from '../assets/cadMetadata.json';
import {
  MODEL_SLOTS,
  type CustomAssetEntry,
  type HybridModelValidation,
  type ModelSlotId,
} from '../assets/modelRegistry';
import { useHybridGltf } from '../assets/useHybridGltf';
import { applyBrakeRotorGlow, prepareLoadedSceneMaterials } from '../materials/materialTuning';
import { DynoBed } from './DynoBed';
import { WheelAssembly } from './WheelAssembly';

interface HybridWheelPairProps {
  simStateRef: React.MutableRefObject<SimState>;
  wheelAngleRef: React.MutableRefObject<number>;
  discTempC?: number;
  asset?: CustomAssetEntry;
  onReport?: (slot: ModelSlotId, report: HybridModelValidation | null) => void;
}

export function HybridWheelPair({
  simStateRef,
  wheelAngleRef,
  discTempC,
  asset,
  onReport,
}: HybridWheelPairProps) {
  const isCustom = Boolean(asset?.url);
  const url = asset?.url ?? `${import.meta.env.BASE_URL}${MODEL_SLOTS.wheel.defaultPath}`;
  const loaded = useHybridGltf('wheel', url, onReport, isCustom);
  const rotorTargetsRef = useRef<Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }>>([]);

  const rootScale = isCustom ? (asset?.scale ?? 1) : cadMeta.wheel.displayScale;

  useEffect(() => {
    if (!loaded) return;
    prepareLoadedSceneMaterials(loaded.scene);
    const targets: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }> = [];
    loaded.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const name = (obj.name || obj.parent?.name || '').toLowerCase();
      if ((name.includes('rotor_l') || name.includes('rotor_r')) && !name.includes('hat')) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          if (std.isMeshStandardMaterial) targets.push({ mesh, mat: std });
        });
      }
    });
    rotorTargetsRef.current = targets;
  }, [loaded]);

  useFrame(() => {
    if (!loaded) return;
    const theta = wheelAngleRef.current;
    if (loaded.nodes.Wheel_L) loaded.nodes.Wheel_L.rotation.z = -theta;
    if (loaded.nodes.Wheel_R) loaded.nodes.Wheel_R.rotation.z = -theta;

    const tempC = discTempC ?? simStateRef.current.brakes.discTempC;
    for (const { mesh, mat } of rotorTargetsRef.current) {
      if (!mesh.userData.__wasHighlighted) {
        applyBrakeRotorGlow(mat, tempC);
      }
    }
  });

  if (!loaded || (loaded.validation && !loaded.validation.valid)) {
    return (
      <>
        <WheelAssembly zPos={1.0} wheelAngleRef={wheelAngleRef} simStateRef={simStateRef} discTempC={discTempC} />
        <WheelAssembly zPos={-1.0} wheelAngleRef={wheelAngleRef} simStateRef={simStateRef} discTempC={discTempC} />
        <DynoBed wheelAngleRef={wheelAngleRef} />
      </>
    );
  }

  return (
    <>
      <primitive object={loaded.scene} position={[0, asset?.offsetY ?? 0, 0]} scale={rootScale} />
      <DynoBed wheelAngleRef={wheelAngleRef} />
    </>
  );
}
