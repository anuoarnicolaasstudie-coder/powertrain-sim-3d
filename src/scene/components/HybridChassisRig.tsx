import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PowertrainMode, SimState } from '../../types/powertrain';
import cadMeta from '../assets/cadMetadata.json';
import {
  MODEL_SLOTS,
  type CustomAssetEntry,
  type HybridModelValidation,
  type ModelSlotId,
} from '../assets/modelRegistry';
import { useHybridGltf } from '../assets/useHybridGltf';
import {
  applyExhaustHeatTint,
  installChassisXrayShader,
  installFrontRotorGlowShader,
  prepareLoadedSceneMaterials,
  setChassisXrayState,
  updateFrontRotorGlowUniform,
} from '../materials/materialTuning';
import type { ChassisViewMode } from './CanvasHudControls';

interface HybridChassisRigProps {
  simStateRef: React.MutableRefObject<SimState>;
  wheelAngleRef?: React.MutableRefObject<number>;
  mode: PowertrainMode;
  chassisMode: ChassisViewMode;
  exploded?: boolean;
  coreTempC?: number;
  discTempC?: number;
  asset?: CustomAssetEntry;
  onReport?: (slot: ModelSlotId, report: HybridModelValidation | null) => void;
}

const PITCH_PIVOT_X = 0.715;
const PITCH_PIVOT_Y = 0.45;
const EXPLODE_CLEARANCE_X = 0.34;
const SPRUNG_NODES = [
  'ChassisSubframe',
  'ChassisMonocoque',
  'IceCoolingExhaust',
  'EvBatteryPack',
] as const;

export function HybridChassisRig({
  simStateRef,
  wheelAngleRef,
  mode,
  chassisMode,
  exploded = false,
  coreTempC = 92,
  discTempC,
  asset,
  onReport,
}: HybridChassisRigProps) {
  const isCustom = Boolean(asset?.url);
  const url = asset?.url ?? `${import.meta.env.BASE_URL}${MODEL_SLOTS.chassis.defaultPath}`;
  const loaded = useHybridGltf('chassis', url, onReport, isCustom);

  const pitchRef = useRef(0);
  const rearCompRef = useRef(0);
  const explodeXRef = useRef(0);
  const xrayMatsRef = useRef<Array<{ mat: THREE.MeshStandardMaterial; isShell: boolean }>>([]);
  const exPipeMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const frontRotorMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);

  const rootScale = isCustom ? (asset?.scale ?? 1) : cadMeta.chassis.displayScale;

  useEffect(() => {
    if (!loaded) return;
    prepareLoadedSceneMaterials(loaded.scene);

    const xrayMats: Array<{ mat: THREE.MeshStandardMaterial; isShell: boolean }> = [];
    const pipeMats: THREE.MeshStandardMaterial[] = [];
    const rotorMats: THREE.MeshStandardMaterial[] = [];

    loaded.scene.traverse((obj) => {
      if (obj.userData.__basePos === undefined) {
        obj.userData.__basePos = obj.position.clone();
      }
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const lower = (obj.name || obj.parent?.name || '').toLowerCase();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

      if (lower.includes('chassismonocoque') || lower.includes('chassissubframe')) {
        const isShell = lower.includes('chassismonocoque');
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          if (!std.isMeshStandardMaterial) return;
          installChassisXrayShader(std);
          xrayMats.push({ mat: std, isShell });
        });
      }
      if (lower.includes('iceexhaustpipes')) {
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          if (std.isMeshStandardMaterial) pipeMats.push(std);
        });
      }
      if ((lower.includes('frontwheel_l') || lower.includes('frontwheel_r')) && !lower.includes('tire')) {
        const sideSign = lower.includes('frontwheel_l') ? -1 : 1;
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          if (!std.isMeshStandardMaterial) return;
          installFrontRotorGlowShader(std, sideSign);
          rotorMats.push(std);
        });
      }
    });

    xrayMatsRef.current = xrayMats;
    exPipeMatsRef.current = pipeMats;
    frontRotorMatsRef.current = rotorMats;
  }, [loaded]);

  useEffect(() => {
    if (!loaded) return;
    if (loaded.nodes.IceCoolingExhaust) {
      loaded.nodes.IceCoolingExhaust.visible = mode === 'ICE';
    }
    if (loaded.nodes.EvBatteryPack) {
      loaded.nodes.EvBatteryPack.visible = mode === 'EV';
    }
    const isXray = chassisMode === 'xray';
    xrayMatsRef.current.forEach(({ mat, isShell }) => {
      setChassisXrayState(mat, isXray, isShell);
    });
  }, [loaded, mode, chassisMode]);

  useFrame((_, rawDelta) => {
    if (!loaded || chassisMode === 'off') return;
    const dt = Math.min(rawDelta, 0.05);
    const s = simStateRef.current;

    const targetPitch = THREE.MathUtils.clamp(s.chassisDynamics.pitchRad, -0.09, 0.09);
    const targetComp = THREE.MathUtils.clamp(s.chassisDynamics.rearCompM, -0.08, 0.08);
    pitchRef.current = THREE.MathUtils.damp(pitchRef.current, targetPitch, 12, dt);
    rearCompRef.current = THREE.MathUtils.damp(rearCompRef.current, targetComp, 14, dt);
    explodeXRef.current = THREE.MathUtils.damp(explodeXRef.current, exploded ? EXPLODE_CLEARANCE_X : 0, 8, dt);

    const p = pitchRef.current;
    const cosP = Math.cos(p);
    const sinP = Math.sin(p);
    const dx = PITCH_PIVOT_X * (1 - cosP) + PITCH_PIVOT_Y * sinP;
    const dy = PITCH_PIVOT_Y * (1 - cosP) - PITCH_PIVOT_X * sinP;

    for (const name of SPRUNG_NODES) {
      const node = loaded.nodes[name];
      if (!node) continue;
      const base = (node.userData.__basePos as THREE.Vector3 | undefined) ?? node.position;
      const extraX = name === 'IceCoolingExhaust' ? explodeXRef.current : 0;
      node.position.x = base.x + dx + extraX;
      node.position.y = base.y + dy;
      node.rotation.z = p;
    }

    const frontAxle = loaded.nodes.FrontAxleSteering;
    if (frontAxle) {
      const base = (frontAxle.userData.__basePos as THREE.Vector3 | undefined) ?? frontAxle.position;
      frontAxle.position.x = base.x + explodeXRef.current;
    }
    if (wheelAngleRef) {
      const theta = wheelAngleRef.current;
      if (loaded.nodes.FrontWheel_L) loaded.nodes.FrontWheel_L.rotation.z = -theta;
      if (loaded.nodes.FrontWheel_R) loaded.nodes.FrontWheel_R.rotation.z = -theta;
    }

    const coilPivotY = cadMeta.chassis.coiloverUpperPivotL_M[1];
    const coilPivotX = cadMeta.chassis.coiloverUpperPivotL_M[0];
    const towerDx = (coilPivotX - PITCH_PIVOT_X) * (cosP - 1) - (coilPivotY - PITCH_PIVOT_Y) * sinP;
    const towerDy = (coilPivotX - PITCH_PIVOT_X) * sinP + (coilPivotY - PITCH_PIVOT_Y) * (cosP - 1);
    const restL = cadMeta.chassis.coiloverRestLengthM || 0.507;
    const springScaleY = THREE.MathUtils.clamp((restL - rearCompRef.current) / restL, 0.72, 1.25);

    for (const side of ['L', 'R'] as const) {
      const coil = loaded.nodes[`Coilover_${side}`];
      const spring = loaded.nodes[`Coilover_${side}_Spring`];
      if (coil) {
        const base = (coil.userData.__basePos as THREE.Vector3 | undefined) ?? coil.position;
        coil.position.x = base.x + towerDx;
        coil.position.y = base.y + towerDy;
      }
      if (spring) {
        spring.scale.y = springScaleY;
      }
    }

    const rotorTempC = discTempC ?? s.brakes.discTempC;
    frontRotorMatsRef.current.forEach((mat) => updateFrontRotorGlowUniform(mat, rotorTempC));

    if (mode === 'ICE') {
      const loadNorm = Math.min(1, Math.max(0, s.engineTorqueNm / 300));
      exPipeMatsRef.current.forEach((mat) => applyExhaustHeatTint(mat, coreTempC, loadNorm * 0.4));
    }
  });

  if (!loaded || (loaded.validation && !loaded.validation.valid)) {
    return null;
  }

  return (
    <group visible={chassisMode !== 'off'} position={[0, asset?.offsetY ?? 0, 0]} scale={rootScale}>
      <primitive object={loaded.scene} />
    </group>
  );
}
