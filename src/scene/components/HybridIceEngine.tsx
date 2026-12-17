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
import { applyExhaustHeatTint, prepareLoadedSceneMaterials } from '../materials/materialTuning';
import { IceEngineMesh } from './IceEngineMesh';
import { dampIceExplodedCovers, updateFourStrokeGlow } from './ice/iceCombustionFx';

interface HybridIceEngineProps {
  simStateRef: React.MutableRefObject<SimState>;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  exploded?: boolean;
  targetX: number;
  throttle: number;
  coreTempC?: number;
  peakTorqueNm?: number;
  asset?: CustomAssetEntry;
  onReport?: (slot: ModelSlotId, report: HybridModelValidation | null) => void;
}

const CYLINDER_PHASES = [0, Math.PI, Math.PI, 0];
const FIRING_OFFSETS = [0, 3 * Math.PI, Math.PI, 2 * Math.PI];

function applyValveLift(
  node: THREE.Object3D | undefined,
  lift: number,
  cosVA: number,
  sinVA: number,
  zDir: number,
  fallbackY: number,
  fallbackZ: number,
): void {
  if (!node) return;
  if (node.userData.__baseY === undefined) {
    node.userData.__baseY = node.position.y || fallbackY;
    node.userData.__baseZ = node.position.z || zDir * fallbackZ;
  }
  node.position.y = (node.userData.__baseY as number) - lift * cosVA;
  node.position.z = (node.userData.__baseZ as number) - zDir * lift * sinVA;
}

export function HybridIceEngine({
  simStateRef,
  timeScale,
  paused,
  cutaway,
  exploded = false,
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
  const estTempRef = useRef(92);
  const gasMatRefs = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
  const headerMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);

  const m = cadMeta.ice;
  const rootScale = isCustom ? (asset?.scale ?? 1) : m.displayScale;

  useEffect(() => {
    if (!loaded) return;
    prepareLoadedSceneMaterials(loaded.scene);
    const exMats: THREE.MeshStandardMaterial[] = [];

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
  }, [loaded, cutaway]);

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
    const cycle720 = theta % (Math.PI * 4);
    const firingActive = s.engineTorqueNm > 5;
    const loadNorm = Math.min(1, Math.max(0, s.engineTorqueNm / Math.max(1, peakTorqueNm)));
    const targetTemp =
      coreTempC !== undefined
        ? coreTempC
        : 92 + (Math.abs(s.enginePowerW) / 220000) * 195 + (s.engineRpm / 8000) * 35;
    estTempRef.current = THREE.MathUtils.damp(estTempRef.current, targetTemp, 1.2, dt);

    headerMatsRef.current.forEach((mat) => applyExhaustHeatTint(mat, estTempRef.current, loadNorm));

    const crank = loaded.nodes.Crankshaft;
    if (crank) crank.rotation.x = theta;
    const flywheel = loaded.nodes.Flywheel;
    if (flywheel && flywheel.parent !== crank) flywheel.rotation.x = theta;
    const inCam = loaded.nodes.IntakeCam;
    if (inCam) inCam.rotation.x = theta * 0.5;
    const exCam = loaded.nodes.ExhaustCam;
    if (exCam) exCam.rotation.x = theta * 0.5;
    const tb = loaded.nodes.ThrottlePlate;
    if (tb) tb.rotation.y = -(0.12 + throttle * 1.38);

    const crankR = isCustom ? 0.14 : m.crankRadiusM;
    const rodL = isCustom ? 0.38 : m.rodLengthM;
    const cosVA = Math.cos(m.valveAngleRad);
    const sinVA = Math.sin(m.valveAngleRad);

    for (let i = 0; i < 4; i += 1) {
      const phi = theta + CYLINDER_PHASES[i];
      const pinY = crankR * Math.cos(phi);
      const pinZ = crankR * Math.sin(phi);
      const pistonY = pinY + Math.sqrt(Math.max(1e-5, rodL * rodL - pinZ * pinZ));

      const piston = loaded.nodes[`Piston_${i + 1}`];
      if (piston) piston.position.y = pistonY;

      const rod = loaded.nodes[`ConRod_${i + 1}`];
      if (rod) {
        rod.position.y = (pinY + pistonY) * 0.5;
        rod.position.z = pinZ * 0.5;
        rod.rotation.x = -Math.atan2(pinZ, pistonY - pinY);
      }

      const sinceFire = (cycle720 - FIRING_OFFSETS[i] + Math.PI * 4) % (Math.PI * 4);
      const inLift =
        sinceFire >= Math.PI * 2 && sinceFire <= Math.PI * 3
          ? m.maxValveLiftM * Math.sin(sinceFire - Math.PI * 2)
          : 0;
      const exLift =
        sinceFire >= Math.PI && sinceFire <= Math.PI * 2
          ? m.maxValveLiftM * Math.sin(sinceFire - Math.PI)
          : 0;

      // Support both 8-pair legacy nodes (Valve_In_1..4) and 16 individual nodes (Valve_I1..I8)
      applyValveLift(loaded.nodes[`Valve_In_${i + 1}`], inLift, cosVA, sinVA, 1, m.valveSeatY_M, m.valveSeatZ_M);
      applyValveLift(loaded.nodes[`Valve_I${i * 2 + 1}`], inLift, cosVA, sinVA, 1, m.valveSeatY_M, m.valveSeatZ_M);
      applyValveLift(loaded.nodes[`Valve_I${i * 2 + 2}`], inLift, cosVA, sinVA, 1, m.valveSeatY_M, m.valveSeatZ_M);
      applyValveLift(loaded.nodes[`Valve_Ex_${i + 1}`], exLift, cosVA, sinVA, -1, m.valveSeatY_M, m.valveSeatZ_M);
      applyValveLift(loaded.nodes[`Valve_E${i * 2 + 1}`], exLift, cosVA, sinVA, -1, m.valveSeatY_M, m.valveSeatZ_M);
      applyValveLift(loaded.nodes[`Valve_E${i * 2 + 2}`], exLift, cosVA, sinVA, -1, m.valveSeatY_M, m.valveSeatZ_M);

      updateFourStrokeGlow(gasMatRefs.current[i], sinceFire, firingActive, loadNorm);
    }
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
