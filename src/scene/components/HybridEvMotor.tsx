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
import { applySectionCutaway, applyTranslucentCutaway, hasSections } from '../cutaway/sectionCutaway';
import { dampExplodedParts, type ExplodeOffsets } from '../cutaway/explodeParts';
import { EvMotorMesh } from './EvMotorMesh';
import { StudioPlinth } from './StudioPlinth';
import { StatorFluxField, type StatorFluxFieldHandle } from './ev/StatorFluxField';

/** Exploded-view offsets in motor metres: lid and power stage lift off, the rotor draws out of the stator. */
const EXPLODE_OFFSETS: ExplodeOffsets = {
  InverterCover: [0, 0.12, 0],
  InverterInternals: [0, 0.045, 0],
  HvCables: [0.06, 0.03, 0],
  EvEndShield: [0.31, 0, 0],
  ResolverStator: [0.27, 0, 0],
  Rotor: [0.22, 0, 0],
};
/** Cradle beams under the four cast mounting feet. */
const MOTOR_CRADLES = [-0.297, 0.297].map((x) => ({ x, topY: -0.485, halfSpan: 0.24 }));

interface HybridEvMotorProps {
  simStateRef: React.MutableRefObject<SimState>;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  exploded?: boolean;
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
  exploded = false,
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
    if (hasSections(loaded.nodes)) applySectionCutaway(loaded.nodes, cadMeta.ev.sections, cutaway);
    else applyTranslucentCutaway(loaded.scene, /evmotor|invertercover|housing|statorcore/i, cutaway);
  }, [loaded, cutaway]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    if (rootRef.current) {
      rootRef.current.position.x = THREE.MathUtils.damp(rootRef.current.position.x, targetX, 8, dt);
    }
    if (!loaded) return;
    if (!isCustom) dampExplodedParts(loaded.nodes, EXPLODE_OFFSETS, exploded, dt);

    const s = simStateRef.current;
    const { engineVis } = computeVisualOmegas(
      s.engineOmegaRadS, s.gearRatio, s.wheelOmegaRadS, timeScale, paused,
    );

    rotorAngleRef.current = (rotorAngleRef.current + engineVis * dt) % (Math.PI * 200);
    const rotor = loaded.nodes.Rotor;
    // Clockwise seen from the front, like the crankshaft, so the same gearbox drives the car forward
    if (rotor) rotor.rotation.x = -rotorAngleRef.current;
    fluxRef.current?.update(-rotorAngleRef.current, s.engineTorqueNm, peakTorqueNm);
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

  const fluxRadiusM = (cadMeta.ev.rotorOdMm + cadMeta.ev.airGapMm) * 0.0005;

  return (
    <group ref={rootRef} position={[targetX, POWERTRAIN_Y + (asset?.offsetY ?? 0), 0]}>
      <primitive object={loaded.scene} scale={rootScale} />
      {!isCustom && !exploded && (
        <group scale={rootScale}>
          <StatorFluxField ref={fluxRef} radius={fluxRadiusM} length={0.185} poles={cadMeta.ev.poleCount} />
        </group>
      )}
      <StudioPlinth size={[1.12, 0.84]} cradles={MOTOR_CRADLES} />
    </group>
  );
}
