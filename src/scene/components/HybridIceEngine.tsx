import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimState } from '../../types/powertrain';
import { POWERTRAIN_Y, computeVisualOmegas } from '../visualSpeed';
import type { CustomAssetEntry, HybridModelValidation, ModelSlotId } from '../assets/modelRegistry';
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
const CRANK_RADIUS = 0.14;
const ROD_LENGTH = 0.38;

export function HybridIceEngine({
  simStateRef,
  timeScale,
  paused,
  cutaway,
  positionX,
  throttle,
  asset,
  onReport,
}: HybridIceEngineProps) {
  const loaded = useHybridGltf('ice', asset?.url ?? null, onReport);
  const crankPhaseRef = useRef(0);

  // Apply cutaway opacity to block/housing meshes without touching moving internals
  useEffect(() => {
    if (!loaded) return;
    loaded.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const lower = obj.name.toLowerCase();
      if (lower.includes('block') || lower.includes('housing') || lower.includes('cover')) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          std.transparent = cutaway;
          std.opacity = cutaway ? 0.24 : 1;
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

    const crank = loaded.nodes.Crankshaft;
    if (crank) crank.rotation.x = theta;

    const flywheel = loaded.nodes.Flywheel;
    if (flywheel && flywheel.parent !== crank) {
      flywheel.rotation.x = theta;
    }

    for (let i = 0; i < 4; i += 1) {
      const phi = theta + CYLINDER_PHASES[i];
      const pinY = CRANK_RADIUS * Math.cos(phi);
      const pinZ = CRANK_RADIUS * Math.sin(phi);
      const pistonY = pinY + Math.sqrt(Math.max(0.001, ROD_LENGTH * ROD_LENGTH - pinZ * pinZ));

      const piston = loaded.nodes[`Piston_${i + 1}`];
      if (piston) piston.position.y = pistonY;

      const rod = loaded.nodes[`ConRod_${i + 1}`];
      if (rod) {
        rod.position.y = (pinY + pistonY) * 0.5;
        rod.position.z = pinZ * 0.5;
        rod.rotation.x = -Math.atan2(pinZ, pistonY - pinY);
      }
    }
  });

  if (!loaded) {
    return (
      <IceEngineMesh
        simStateRef={simStateRef}
        timeScale={timeScale}
        paused={paused}
        cutaway={cutaway}
        positionX={positionX}
        throttle={throttle}
      />
    );
  }

  return (
    <primitive
      object={loaded.scene}
      position={[positionX, POWERTRAIN_Y + (asset?.offsetY ?? 0), 0]}
      scale={asset?.scale ?? 1}
    />
  );
}
