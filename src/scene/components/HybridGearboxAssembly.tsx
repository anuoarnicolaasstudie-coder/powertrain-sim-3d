import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PowertrainMode, SimState } from '../../types/powertrain';
import { POWERTRAIN_Y, computeVisualOmegas } from '../visualSpeed';
import {
  MODEL_SLOTS,
  type CustomAssetEntry,
  type HybridModelValidation,
  type ModelSlotId,
} from '../assets/modelRegistry';
import { useHybridGltf } from '../assets/useHybridGltf';
import { prepareLoadedSceneMaterials } from '../materials/materialTuning';

interface HybridGearboxAssemblyProps {
  simStateRef: React.MutableRefObject<SimState>;
  wheelAngleRef: React.MutableRefObject<number>;
  mode: PowertrainMode;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  exploded: boolean;
  asset?: CustomAssetEntry;
  onReport?: (slot: ModelSlotId, report: HybridModelValidation | null) => void;
  fallback: React.ReactNode;
}

const SYNCHRO_SLIDE_GLB = 0.0085;
const TORQUE_GLOW = new THREE.Color('#f59e0b');
const GEAR_PAIRS = [1, 2, 3, 4, 5, 6] as const;
const SYNCHRO_PAIRS = ['12', '34', '56'] as const;

function applyGearEmissive(node: THREE.Object3D | undefined, intensity: number): void {
  if (!node) return;
  node.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.__wasHighlighted) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m) => {
      const std = m as THREE.MeshStandardMaterial;
      if (!std.isMeshStandardMaterial) return;
      if (intensity > 0) {
        std.emissive.copy(TORQUE_GLOW);
        std.emissiveIntensity = intensity;
      } else {
        std.emissive.setHex(0x000000);
        std.emissiveIntensity = 0;
      }
    });
  });
}

function captureBaseX(node: THREE.Object3D | undefined): number {
  if (!node) return 0;
  if (node.userData.__baseX === undefined) {
    node.userData.__baseX = node.position.x;
  }
  return node.userData.__baseX as number;
}

export function HybridGearboxAssembly({
  simStateRef,
  wheelAngleRef,
  mode,
  timeScale,
  paused,
  cutaway,
  exploded,
  asset,
  onReport,
  fallback,
}: HybridGearboxAssemblyProps) {
  const rootRef = useRef<THREE.Group>(null);
  const isCustom = Boolean(asset?.url);
  const url = asset?.url ?? `${import.meta.env.BASE_URL}${MODEL_SLOTS.gearbox.defaultPath}`;
  const loaded = useHybridGltf('gearbox', url, onReport, isCustom);

  const inAngleRef = useRef(0);
  const outAngleRef = useRef(0);
  const shaftWorldXRef = useRef(-0.55);
  const axleWorldXRef = useRef(-1.75);

  const rootScale = isCustom ? (asset?.scale ?? 1) : 2.0;

  useEffect(() => {
    if (!loaded) return;
    prepareLoadedSceneMaterials(loaded.scene);

    loaded.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const lower = (obj.name || obj.parent?.name || '').toLowerCase();
      if (lower.includes('gearboxhousing') || lower.includes('diffhousing')) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          std.transparent = cutaway;
          std.opacity = cutaway ? 0.18 : 1;
          std.depthWrite = !cutaway;
          std.needsUpdate = true;
        });
      }
    });

    const isIce = mode === 'ICE';
    loaded.scene.traverse((obj) => {
      const name = obj.name;
      if (!name) return;
      if (/^(Synchro|ShiftFork|BlockerRings)_(12|34|56)$/.test(name) || name === 'SelectorRails') {
        obj.visible = isIce;
      } else if (/^(MainGear|CounterGear)_([2-6])$/.test(name)) {
        obj.visible = isIce;
      } else if (/^(MainGear|CounterGear)_1$/.test(name)) {
        obj.visible = true;
      }
    });
  }, [loaded, cutaway, mode]);

  useFrame((_, rawDelta) => {
    if (!loaded) return;
    const dt = Math.min(rawDelta, 0.05);
    const s = simStateRef.current;

    const gearboxTargetX = exploded ? 0.76 : 0.55;
    const shaftTargetX = exploded ? -0.68 : -0.55;
    const axleTargetX = exploded ? -2.25 : -1.75;

    if (rootRef.current) {
      rootRef.current.position.x = THREE.MathUtils.damp(rootRef.current.position.x, gearboxTargetX, 8, dt);
    }
    shaftWorldXRef.current = THREE.MathUtils.damp(shaftWorldXRef.current, shaftTargetX, 8, dt);
    axleWorldXRef.current = THREE.MathUtils.damp(axleWorldXRef.current, axleTargetX, 8, dt);

    const rootX = rootRef.current?.position.x ?? gearboxTargetX;
    const rootDx = rootX - 0.55;
    const shaftDeltaGlb = (shaftWorldXRef.current - -0.55 - rootDx) / rootScale;
    const axleDeltaGlb = (axleWorldXRef.current - -1.75 - rootDx) / rootScale;

    if (loaded.nodes.Driveshaft) {
      loaded.nodes.Driveshaft.position.x = captureBaseX(loaded.nodes.Driveshaft) + shaftDeltaGlb;
    }
    if (loaded.nodes.DiffHousing) {
      loaded.nodes.DiffHousing.position.x = captureBaseX(loaded.nodes.DiffHousing) + axleDeltaGlb;
    }
    if (loaded.nodes.DiffRingCarrier) {
      loaded.nodes.DiffRingCarrier.position.x =
        captureBaseX(loaded.nodes.DiffRingCarrier) + axleDeltaGlb;
    }
    if (loaded.nodes.DiffPinion) {
      loaded.nodes.DiffPinion.position.x = captureBaseX(loaded.nodes.DiffPinion) + axleDeltaGlb;
    }

    const { engineVis, driveshaftVis } = computeVisualOmegas(
      s.engineOmegaRadS, s.gearRatio, s.wheelOmegaRadS, timeScale, paused,
    );
    inAngleRef.current = (inAngleRef.current + engineVis * dt) % (Math.PI * 200);
    outAngleRef.current = (outAngleRef.current + driveshaftVis * dt) % (Math.PI * 200);

    if (loaded.nodes.InputShaft) loaded.nodes.InputShaft.rotation.x = inAngleRef.current;
    if (loaded.nodes.CounterShaft) loaded.nodes.CounterShaft.rotation.x = -inAngleRef.current / 1.5;
    if (loaded.nodes.OutputShaft) loaded.nodes.OutputShaft.rotation.x = outAngleRef.current;
    if (loaded.nodes.Driveshaft) loaded.nodes.Driveshaft.rotation.x = outAngleRef.current;
    if (loaded.nodes.DiffPinion) loaded.nodes.DiffPinion.rotation.x = outAngleRef.current;
    if (loaded.nodes.DiffRingCarrier) {
      loaded.nodes.DiffRingCarrier.rotation.z = -wheelAngleRef.current;
    }

    const activeGear = Math.min(6, Math.max(1, s.gearIndex + 1));
    const torqueLoad = Math.min(1, Math.abs(s.engineTorqueNm) / 280);
    if (mode === 'ICE') {
      const targets: Record<(typeof SYNCHRO_PAIRS)[number], number> = {
        '12': activeGear === 1 ? SYNCHRO_SLIDE_GLB : activeGear === 2 ? -SYNCHRO_SLIDE_GLB : 0,
        '34': activeGear === 3 ? SYNCHRO_SLIDE_GLB : activeGear === 4 ? -SYNCHRO_SLIDE_GLB : 0,
        '56': activeGear === 5 ? SYNCHRO_SLIDE_GLB : activeGear === 6 ? -SYNCHRO_SLIDE_GLB : 0,
      };
      SYNCHRO_PAIRS.forEach((pair) => {
        const syn = loaded.nodes[`Synchro_${pair}`];
        const fork = loaded.nodes[`ShiftFork_${pair}`];
        if (syn) syn.position.x = THREE.MathUtils.damp(syn.position.x, targets[pair], 14, dt);
        if (fork) fork.position.x = THREE.MathUtils.damp(fork.position.x, targets[pair], 14, dt);
      });
      GEAR_PAIRS.forEach((g) => {
        const glow = g === activeGear ? 0.16 + torqueLoad * 0.42 : 0;
        applyGearEmissive(loaded.nodes[`MainGear_${g}`], glow);
        applyGearEmissive(loaded.nodes[`CounterGear_${g}`], glow);
      });
    } else {
      applyGearEmissive(loaded.nodes.MainGear_1, 0.12 + torqueLoad * 0.35);
      applyGearEmissive(loaded.nodes.CounterGear_1, 0.12 + torqueLoad * 0.35);
    }
  });

  if (!loaded || (loaded.validation && !loaded.validation.valid)) {
    return <>{fallback}</>;
  }

  return (
    <group ref={rootRef} position={[exploded ? 0.76 : 0.55, POWERTRAIN_Y + (asset?.offsetY ?? 0), 0]}>
      <primitive object={loaded.scene} scale={rootScale} />
      <mesh position={[-0.02, -POWERTRAIN_Y + 0.015, 0]} receiveShadow>
        <boxGeometry args={[0.64, 0.03, 0.56]} />
        <meshStandardMaterial color="#202020" metalness={0.68} roughness={0.44} />
      </mesh>
      <mesh position={[-0.02, -POWERTRAIN_Y + 0.09, 0]} castShadow>
        <boxGeometry args={[0.24, 0.12, 0.28]} />
        <meshStandardMaterial color="#363c48" metalness={0.75} roughness={0.38} />
      </mesh>
    </group>
  );
}
