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
import {
  applyExhaustHeatTint,
  applyTurboHeatGlow,
  prepareLoadedSceneMaterials,
} from '../materials/materialTuning';
import { IceEngineMesh } from './IceEngineMesh';
import {
  dampIceExplodedCovers,
  updateIceSliderCrankAndValves,
} from './ice/iceCombustionFx';

interface HybridIceEngineProps {
  simStateRef: React.MutableRefObject<SimState>;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  exploded?: boolean;
  hasTurbo?: boolean;
  targetX: number;
  throttle: number;
  coreTempC?: number;
  peakTorqueNm?: number;
  asset?: CustomAssetEntry;
  onReport?: (slot: ModelSlotId, report: HybridModelValidation | null) => void;
}

export function HybridIceEngine({
  simStateRef,
  timeScale,
  paused,
  cutaway,
  exploded = false,
  hasTurbo = false,
  targetX,
  throttle,
  coreTempC,
  peakTorqueNm = 240,
  asset,
  onReport,
}: HybridIceEngineProps) {
  const rootRef = useRef<THREE.Group>(null);
  const isCustom = Boolean(asset?.url);
  const url = asset?.url ?? `${import.meta.env.BASE_URL}${MODEL_SLOTS.ice.defaultPath}`;
  const loaded = useHybridGltf('ice', url, onReport, isCustom);
  const crankPhaseRef = useRef(0);
  const turboPhaseRef = useRef(0);
  const estTempRef = useRef(92);
  const gasMatRefs = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
  const headerMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const turboMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);

  const m = cadMeta.ice;
  const rootScale = isCustom ? (asset?.scale ?? 1) : m.displayScale;

  useEffect(() => {
    if (!loaded) return;
    prepareLoadedSceneMaterials(loaded.scene);
    const exMats: THREE.MeshStandardMaterial[] = [];
    const tbMats: THREE.MeshStandardMaterial[] = [];

    if (loaded.nodes.TurboHousing) loaded.nodes.TurboHousing.visible = hasTurbo;
    if (loaded.nodes.TurboWheel) loaded.nodes.TurboWheel.visible = hasTurbo;

    loaded.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const lower = (obj.name || obj.parent?.name || '').toLowerCase();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

      if (lower.includes('exhaust')) {
        mats.forEach((mat) => {
          if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
            exMats.push(mat as THREE.MeshStandardMaterial);
          }
        });
      }
      if (lower.includes('turbohousing')) {
        mats.forEach((mat) => {
          if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
            tbMats.push(mat as THREE.MeshStandardMaterial);
          }
        });
      }

      if (
        lower.includes('block') ||
        lower.includes('cylinderhead') ||
        lower.includes('valvecover') ||
        lower.includes('oilpan')
      ) {
        mats.forEach((mat) => {
          const std = mat as THREE.MeshStandardMaterial;
          std.transparent = cutaway;
          std.opacity = cutaway ? (lower.includes('valvecover') ? 0.28 : 0.18) : 1;
          std.depthWrite = !cutaway;
          std.needsUpdate = true;
        });
      }
    });

    headerMatsRef.current = exMats;
    turboMatsRef.current = tbMats;
  }, [loaded, cutaway, hasTurbo]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    if (rootRef.current) {
      rootRef.current.position.x = THREE.MathUtils.damp(rootRef.current.position.x, targetX, 8, dt);
    }
    if (!loaded) return;

    dampIceExplodedCovers(loaded.nodes, exploded, dt);

    const s = simStateRef.current;
    const { engineVis } = computeVisualOmegas(
      s.engineOmegaRadS, s.gearRatio, s.wheelOmegaRadS, timeScale, paused,
    );

    crankPhaseRef.current = (crankPhaseRef.current + engineVis * dt) % (Math.PI * 400);
    const theta = crankPhaseRef.current;
    const firingActive = s.engineTorqueNm > 5;
    const loadNorm = Math.min(1, Math.max(0, s.engineTorqueNm / Math.max(1, peakTorqueNm)));
    const targetTemp =
      coreTempC !== undefined
        ? coreTempC
        : 92 + (Math.abs(s.enginePowerW) / 220000) * 195 + (s.engineRpm / 8000) * 35;
    estTempRef.current = THREE.MathUtils.damp(estTempRef.current, targetTemp, 1.2, dt);

    headerMatsRef.current.forEach((mat) => applyExhaustHeatTint(mat, estTempRef.current, loadNorm));
    const showTurbo = hasTurbo || s.turbo.enabled;
    if (loaded.nodes.TurboHousing) loaded.nodes.TurboHousing.visible = showTurbo;
    if (loaded.nodes.TurboWheel) {
      loaded.nodes.TurboWheel.visible = showTurbo;
      if (showTurbo && !paused) {
        const turboVis = Math.min(48, s.turbo.turboOmegaRadS * 0.004 * timeScale);
        turboPhaseRef.current = (turboPhaseRef.current + turboVis * dt) % (Math.PI * 400);
        loaded.nodes.TurboWheel.rotation.x = turboPhaseRef.current;
      }
    }
    if (showTurbo) {
      turboMatsRef.current.forEach((mat) =>
        applyTurboHeatGlow(mat, s.turbo.turboRpm, s.turbo.boostPressurePa, estTempRef.current),
      );
    }

    updateIceSliderCrankAndValves(
      loaded.nodes,
      gasMatRefs.current,
      theta,
      throttle,
      firingActive,
      loadNorm,
      {
        crankRadiusM: isCustom ? 0.14 : m.crankRadiusM,
        rodLengthM: isCustom ? 0.38 : m.rodLengthM,
        valveAngleRad: m.valveAngleRad,
        maxValveLiftM: m.maxValveLiftM,
        valveSeatY_M: m.valveSeatY_M,
        valveSeatZ_M: m.valveSeatZ_M,
      },
    );
  });

  if (!loaded || (loaded.validation && !loaded.validation.valid)) {
    return (
      <IceEngineMesh
        simStateRef={simStateRef}
        timeScale={timeScale}
        paused={paused}
        cutaway={cutaway}
        targetX={targetX}
        throttle={throttle}
        coreTempC={coreTempC}
        peakTorqueNm={peakTorqueNm}
      />
    );
  }

  return (
    <group ref={rootRef} position={[targetX, POWERTRAIN_Y + (asset?.offsetY ?? 0), 0]}>
      <primitive object={loaded.scene} scale={rootScale} />
      {cutaway && (
        <>
          <pointLight position={[0, 0.05, 0]} color="#f59e0b" intensity={0.9} distance={1.25} decay={2} />
          <pointLight position={[0, 0.38, 0]} color="#dc2626" intensity={0.7} distance={1.2} decay={2} />
        </>
      )}
      {!isCustom && (
        <group scale={rootScale}>
          {m.cylX_M.map((cx, idx) => (
            <mesh key={`gas-${idx}`} position={[cx, 0.202, 0]}>
              <cylinderGeometry args={[0.041, 0.041, 0.056, 20]} />
              <meshStandardMaterial
                ref={(el) => {
                  gasMatRefs.current[idx] = el;
                }}
                color="#fb923c"
                emissive="#f97316"
                emissiveIntensity={0}
                transparent
                opacity={0}
                depthWrite={false}
              />
            </mesh>
          ))}
        </group>
      )}
      <mesh position={[0, -POWERTRAIN_Y + 0.015, 0]} receiveShadow>
        <boxGeometry args={[1.05, 0.03, 0.78]} />
        <meshStandardMaterial color="#202020" metalness={0.68} roughness={0.44} />
      </mesh>
      {[-0.36, 0.36].map((mx, idx) => (
        <mesh key={`stand-${idx}`} position={[mx, -0.59, 0]} castShadow>
          <boxGeometry args={[0.08, 0.14, 0.56]} />
          <meshStandardMaterial color="#303030" metalness={0.75} roughness={0.38} />
        </mesh>
      ))}
    </group>
  );
}
