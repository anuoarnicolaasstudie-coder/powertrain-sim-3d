import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimState } from '../../types/powertrain';
import { POWERTRAIN_Y, computeVisualOmegas } from '../visualSpeed';
import cadMeta from '../assets/cadMetadata.json';
import { MODEL_SLOTS, type CustomAssetEntry, type HybridModelValidation, type ModelSlotId } from '../assets/modelRegistry';
import { useHybridGltf } from '../assets/useHybridGltf';
import { IceEngineMesh } from './IceEngineMesh';

interface HybridIceEngineProps {
  simStateRef: React.MutableRefObject<SimState>;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  positionX: number;
  throttle: number;
  asset?: CustomAssetEntry;
  onReport?: (slot: ModelSlotId, report: HybridModelValidation | null) => void;
}

const CYLINDER_PHASES = [0, Math.PI, Math.PI, 0];
const FIRING_OFFSETS = [0, 3 * Math.PI, Math.PI, 2 * Math.PI];

export function HybridIceEngine({
  simStateRef, timeScale, paused, cutaway, positionX, throttle, asset, onReport,
}: HybridIceEngineProps) {
  const isCustom = Boolean(asset?.url);
  const url = asset?.url ?? `${import.meta.env.BASE_URL}${MODEL_SLOTS.ice.defaultPath}`;
  const loaded = useHybridGltf('ice', url, onReport, isCustom);
  const crankPhaseRef = useRef(0);
  const gasMatRefs = useRef<(THREE.MeshStandardMaterial | null)[]>([]);

  const m = cadMeta.ice;
  const rootScale = isCustom ? (asset?.scale ?? 1) : m.displayScale;

  useEffect(() => {
    if (!loaded) return;
    loaded.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const lower = (obj.name || obj.parent?.name || '').toLowerCase();
      if (lower.includes('block') || lower.includes('head') || lower.includes('cover') || lower.includes('pan')) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((mat) => {
          const std = mat as THREE.MeshStandardMaterial;
          std.transparent = cutaway;
          std.opacity = cutaway ? (lower.includes('cover') ? 0.28 : 0.2) : 1;
          std.depthWrite = !cutaway;
          std.needsUpdate = true;
        });
      }
    });
  }, [loaded, cutaway]);

  useFrame((_, rawDelta) => {
    if (!loaded) return;
    const dt = Math.min(rawDelta, 0.05);
    const s = simStateRef.current;
    const { engineVis } = computeVisualOmegas(
      s.engineOmegaRadS, s.gearRatio, s.wheelOmegaRadS, timeScale, paused,
    );

    crankPhaseRef.current = (crankPhaseRef.current + engineVis * dt) % (Math.PI * 400);
    const theta = crankPhaseRef.current;
    const cycle720 = theta % (Math.PI * 4);
    const firingActive = s.engineTorqueNm > 5;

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
      const vIn = loaded.nodes[`Valve_In_${i + 1}`];
      if (vIn) {
        const lift = sinceFire >= Math.PI * 2 && sinceFire <= Math.PI * 3
          ? m.maxValveLiftM * Math.sin(sinceFire - Math.PI * 2) : 0;
        vIn.position.y = m.valveSeatY_M - lift * cosVA;
        vIn.position.z = m.valveSeatZ_M - lift * sinVA;
      }
      const vEx = loaded.nodes[`Valve_Ex_${i + 1}`];
      if (vEx) {
        const lift = sinceFire >= Math.PI && sinceFire <= Math.PI * 2
          ? m.maxValveLiftM * Math.sin(sinceFire - Math.PI) : 0;
        vEx.position.y = m.valveSeatY_M - lift * cosVA;
        vEx.position.z = -m.valveSeatZ_M + lift * sinVA;
      }

      const gasMat = gasMatRefs.current[i];
      if (gasMat) {
        if (firingActive && sinceFire < 0.85) {
          const p = Math.sin((sinceFire / 0.85) * Math.PI);
          gasMat.color.set('#fb923c'); gasMat.emissive.set('#f97316');
          gasMat.opacity = p * 0.88; gasMat.emissiveIntensity = p * 3.5;
        } else if (sinceFire >= Math.PI * 2 && sinceFire <= Math.PI * 3) {
          const p = Math.sin(sinceFire - Math.PI * 2);
          gasMat.color.set('#38bdf8'); gasMat.emissive.set('#0284c7');
          gasMat.opacity = p * 0.25; gasMat.emissiveIntensity = p * 0.7;
        } else {
          gasMat.opacity = 0; gasMat.emissiveIntensity = 0;
        }
      }
    }
  });

  if (!loaded || (loaded.validation && !loaded.validation.valid)) {
    return (
      <IceEngineMesh
        simStateRef={simStateRef} timeScale={timeScale} paused={paused}
        cutaway={cutaway} positionX={positionX} throttle={throttle}
      />
    );
  }

  return (
    <group position={[positionX, POWERTRAIN_Y + (asset?.offsetY ?? 0), 0]}>
      <primitive object={loaded.scene} scale={rootScale} />
      {/* 4-stroke combustion flash zones inside B-Rep cylinder bores */}
      {!isCustom && (
        <group scale={rootScale}>
          {m.cylX_M.map((cx, idx) => (
            <mesh key={`gas-${idx}`} position={[cx, 0.212, 0]}>
              <cylinderGeometry args={[0.04, 0.04, 0.026, 18]} />
              <meshStandardMaterial
                ref={(el) => { gasMatRefs.current[idx] = el; }}
                color="#fb923c" emissive="#f97316" emissiveIntensity={0}
                transparent opacity={0} depthWrite={false}
              />
            </mesh>
          ))}
        </group>
      )}
      {/* Grounded Dyno Engine Stand Flush on y = 0 */}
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
