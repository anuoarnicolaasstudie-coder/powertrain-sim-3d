import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import cadMeta from '../assets/cadMetadata.json';
import {
  MODEL_SLOTS,
  type CustomAssetEntry,
  type HybridModelValidation,
  type ModelSlotId,
} from '../assets/modelRegistry';
import { useHybridGltf } from '../assets/useHybridGltf';
import { POWERTRAIN_Y, ROLLER_R, TIRE_OUTER_R } from '../visualSpeed';
import { WheelAssembly } from './WheelAssembly';
import type * as THREE from 'three';

interface HybridWheelPairProps {
  wheelAngleRef: React.MutableRefObject<number>;
  asset?: CustomAssetEntry;
  onReport?: (slot: ModelSlotId, report: HybridModelValidation | null) => void;
}

const ROLLER_GROOVES = [0, 1, 2, 3, 4, 5].map((i) => (i * Math.PI) / 3);
const ROLLER_LOCAL_Y = -(TIRE_OUTER_R + ROLLER_R);
const BED_BASE_H = 0.03;
const BED_BASE_LOCAL_Y = -POWERTRAIN_Y + BED_BASE_H * 0.5;
const STANCHION_H = ROLLER_LOCAL_Y - (BED_BASE_LOCAL_Y + BED_BASE_H * 0.5);

function DynoRollerStand({ zPos, rollerSpinRef }: {
  zPos: number;
  rollerSpinRef: React.MutableRefObject<THREE.Group | null>;
}) {
  return (
    <group position={[0, 0, zPos]}>
      <mesh position={[0, BED_BASE_LOCAL_Y, 0]} receiveShadow>
        <boxGeometry args={[0.42, BED_BASE_H, 0.44]} />
        <meshStandardMaterial color="#202020" metalness={0.68} roughness={0.44} />
      </mesh>
      {[-0.19, 0.19].map((sz, idx) => (
        <mesh
          key={`st-${idx}`}
          position={[0, BED_BASE_LOCAL_Y + BED_BASE_H * 0.5 + STANCHION_H * 0.5, sz]}
          castShadow
        >
          <boxGeometry args={[0.16, STANCHION_H + 0.05, 0.04]} />
          <meshStandardMaterial color="#303030" metalness={0.75} roughness={0.38} />
        </mesh>
      ))}
      <group ref={rollerSpinRef} position={[0, ROLLER_LOCAL_Y, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[ROLLER_R, ROLLER_R, 0.34, 24]} />
          <meshStandardMaterial color="#4b5563" metalness={0.85} roughness={0.28} />
        </mesh>
        {ROLLER_GROOVES.map((a, idx) => (
          <mesh
            key={`gr-${idx}`}
            position={[(ROLLER_R + 0.002) * Math.cos(a), (ROLLER_R + 0.002) * Math.sin(a), 0]}
            rotation={[0, 0, a]}
          >
            <boxGeometry args={[0.008, 0.014, 0.32]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.24} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export function HybridWheelPair({ wheelAngleRef, asset, onReport }: HybridWheelPairProps) {
  const isCustom = Boolean(asset?.url);
  const url = asset?.url ?? `${import.meta.env.BASE_URL}${MODEL_SLOTS.wheel.defaultPath}`;
  const loaded = useHybridGltf('wheel', url, onReport, isCustom);
  const rollerLRef = useRef<THREE.Group | null>(null);
  const rollerRRef = useRef<THREE.Group | null>(null);

  const rootScale = isCustom ? (asset?.scale ?? 1) : cadMeta.wheel.displayScale;

  useFrame(() => {
    const theta = wheelAngleRef.current;
    const rollerAngle = theta * (TIRE_OUTER_R / ROLLER_R);
    if (rollerLRef.current) rollerLRef.current.rotation.z = rollerAngle;
    if (rollerRRef.current) rollerRRef.current.rotation.z = rollerAngle;
    if (!loaded) return;
    if (loaded.nodes.Wheel_L) loaded.nodes.Wheel_L.rotation.z = -theta;
    if (loaded.nodes.Wheel_R) loaded.nodes.Wheel_R.rotation.z = -theta;
  });

  if (!loaded || (loaded.validation && !loaded.validation.valid)) {
    return (
      <>
        <WheelAssembly zPos={1.0} wheelAngleRef={wheelAngleRef} />
        <WheelAssembly zPos={-1.0} wheelAngleRef={wheelAngleRef} />
      </>
    );
  }

  return (
    <>
      <primitive object={loaded.scene} position={[0, asset?.offsetY ?? 0, 0]} scale={rootScale} />
      <DynoRollerStand zPos={-1.0} rollerSpinRef={rollerLRef} />
      <DynoRollerStand zPos={1.0} rollerSpinRef={rollerRRef} />
    </>
  );
}
