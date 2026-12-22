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
import { applyExhaustGlow, applyTurboHeatGlow, prepareLoadedSceneMaterials } from '../materials/materialTuning';
import { applySectionCutaway, applyTranslucentCutaway, hasSections, ownMeshes } from '../cutaway/sectionCutaway';
import { IceEngineMesh } from './IceEngineMesh';
import { StudioPlinth } from './StudioPlinth';
import { TimingChainLinks } from './ice/TimingChainLinks';
import { dampIceExplodedCovers } from './ice/iceExplode';
import { updateIceKinematics, type IceKinematicsSpec } from './ice/iceKinematics';

const TURBO_PART = /^(Turbo|IceTurbo)/;
const HOT_NODES = ['ExhaustHeader', 'TurboManifold'];
/** Beams under the stepped front of the oil pan and under the bellhousing flange. */
const ENGINE_CRADLES = [
  { x: 0.4, topY: -0.268, halfSpan: 0.27 },
  { x: -0.5, topY: -0.42, halfSpan: 0.2 },
];
/** User-supplied GLBs keep the unit-crank convention documented for custom assets. */
const CUSTOM_CRANK = { crankRadiusM: 0.14, rodLengthM: 0.38 };

function standardMaterials(node: THREE.Object3D | undefined, role?: string): THREE.MeshStandardMaterial[] {
  if (!node) return [];
  return ownMeshes(node)
    .map((mesh) => (mesh.userData.__solidMaterial ?? mesh.material) as THREE.MeshStandardMaterial)
    .filter((mat) => mat.isMeshStandardMaterial && (!role || mat.name === role));
}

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
  const gasRefs = useRef<(THREE.Mesh | null)[]>([]);
  const hotMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const turboMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);

  const m = cadMeta.ice;
  const rootScale = isCustom ? (asset?.scale ?? 1) : m.displayScale;
  const kinematics: IceKinematicsSpec = isCustom ? { ...m, ...CUSTOM_CRANK } : m;

  useEffect(() => {
    if (!loaded) return;
    const { nodes, scene } = loaded;
    prepareLoadedSceneMaterials(scene);
    hotMatsRef.current = HOT_NODES.flatMap((name) => standardMaterials(nodes[name]));
    turboMatsRef.current = ['TurboHousing', 'TurboHousing_Section'].flatMap((name) =>
      standardMaterials(nodes[name], isCustom ? undefined : 'nodularIron'),
    );
  }, [loaded, isCustom]);

  useEffect(() => {
    if (!loaded) return;
    const { nodes, scene } = loaded;
    if (hasSections(nodes)) {
      applySectionCutaway(nodes, m.sections, cutaway, (name) => !hasTurbo && TURBO_PART.test(name));
    } else {
      applyTranslucentCutaway(scene, /block|cylinderhead|valvecover|oilpan/i, cutaway);
    }
    Object.keys(nodes).forEach((name) => {
      if (TURBO_PART.test(name) && !name.endsWith('_Section') && !name.includes('_geo')) nodes[name].visible = hasTurbo;
    });
    if (nodes.ExhaustHeader && nodes.TurboManifold) nodes.ExhaustHeader.visible = !hasTurbo;
  }, [loaded, cutaway, hasTurbo, m.sections]);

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

    hotMatsRef.current.forEach((mat) => applyExhaustGlow(mat, estTempRef.current, loadNorm));
    if (hasTurbo) {
      if (!paused && loaded.nodes.TurboWheel) {
        const turboVis = Math.min(48, s.turbo.turboOmegaRadS * 0.004 * timeScale);
        turboPhaseRef.current = (turboPhaseRef.current + turboVis * dt) % (Math.PI * 400);
        loaded.nodes.TurboWheel.rotation.x = turboPhaseRef.current;
      }
      turboMatsRef.current.forEach((mat) =>
        applyTurboHeatGlow(mat, s.turbo.turboRpm, s.turbo.boostPressurePa, estTempRef.current),
      );
    }
    updateIceKinematics(loaded.nodes, gasRefs.current, theta, throttle, firingActive, loadNorm, kinematics);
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
      {!isCustom && (
        <group scale={rootScale}>
          <TimingChainLinks nodes={loaded.nodes} spec={m.timingChain} crankAngleRef={crankPhaseRef} />
          {m.cylX_M.map((cx, idx) => (
            <mesh
              key={`gas-${idx}`}
              ref={(el) => {
                gasRefs.current[idx] = el;
              }}
              position={[cx, m.deckY_M, 0]}
              visible={cutaway}
            >
              <cylinderGeometry args={[m.boreM / 2 - 0.0006, m.boreM / 2 - 0.0006, 1, 40]} />
              <meshStandardMaterial
                color="#fb923c"
                emissive="#f97316"
                emissiveIntensity={0}
                transparent
                opacity={0}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
          ))}
        </group>
      )}
      <StudioPlinth size={[1.16, 0.86]} cradles={ENGINE_CRADLES} />
    </group>
  );
}
