import { useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import cadMeta from '../assets/cadMetadata.json';
import {
  MODEL_SLOTS,
  type CustomAssetEntry,
  type HybridModelValidation,
  type ModelSlotId,
} from '../assets/modelRegistry';
import { useHybridGltf } from '../assets/useHybridGltf';
import { prepareLoadedSceneMaterials } from '../materials/materialTuning';
import { DynoBed } from './DynoBed';
import { WheelAssembly } from './WheelAssembly';

interface HybridWheelPairProps {
  wheelAngleRef: React.MutableRefObject<number>;
  asset?: CustomAssetEntry;
  onReport?: (slot: ModelSlotId, report: HybridModelValidation | null) => void;
}

export function HybridWheelPair({ wheelAngleRef, asset, onReport }: HybridWheelPairProps) {
  const isCustom = Boolean(asset?.url);
  const url = asset?.url ?? `${import.meta.env.BASE_URL}${MODEL_SLOTS.wheel.defaultPath}`;
  const loaded = useHybridGltf('wheel', url, onReport, isCustom);

  const rootScale = isCustom ? (asset?.scale ?? 1) : cadMeta.wheel.displayScale;

  useEffect(() => {
    if (!loaded) return;
    prepareLoadedSceneMaterials(loaded.scene);
  }, [loaded]);

  useFrame(() => {
    if (!loaded) return;
    const theta = wheelAngleRef.current;
    if (loaded.nodes.Wheel_L) loaded.nodes.Wheel_L.rotation.z = -theta;
    if (loaded.nodes.Wheel_R) loaded.nodes.Wheel_R.rotation.z = -theta;
  });

  if (!loaded || (loaded.validation && !loaded.validation.valid)) {
    return (
      <>
        <WheelAssembly zPos={1.0} wheelAngleRef={wheelAngleRef} />
        <WheelAssembly zPos={-1.0} wheelAngleRef={wheelAngleRef} />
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
