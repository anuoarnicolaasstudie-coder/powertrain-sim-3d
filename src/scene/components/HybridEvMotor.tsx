import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimState } from '../../types/powertrain';
import { POWERTRAIN_Y, computeVisualOmegas } from '../visualSpeed';
import type { CustomAssetEntry, HybridModelValidation, ModelSlotId } from '../assets/modelRegistry';
import { useHybridGltf } from '../assets/useHybridGltf';
import { EvMotorMesh } from './EvMotorMesh';

interface HybridEvMotorProps {
  simStateRef: React.MutableRefObject<SimState>;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  positionX: number;
  peakTorqueNm: number;
  asset?: CustomAssetEntry;
  onReport?: (slot: ModelSlotId, report: HybridModelValidation | null) => void;
}

export function HybridEvMotor({
  simStateRef,
  timeScale,
  paused,
  cutaway,
  positionX,
  peakTorqueNm,
  asset,
  onReport,
}: HybridEvMotorProps) {
  const loaded = useHybridGltf('ev', asset?.url ?? null, onReport);
  const rotorAngleRef = useRef(0);

  useEffect(() => {
    if (!loaded) return;
    loaded.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const lower = obj.name.toLowerCase();
      if (lower.includes('stator') || lower.includes('housing') || lower === 'evmotor') {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          std.transparent = cutaway;
          std.opacity = cutaway ? 0.25 : 1;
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

    rotorAngleRef.current = (rotorAngleRef.current + engineVis * dt) % (Math.PI * 200);
    const rotor = loaded.nodes.Rotor;
    if (rotor) {
      rotor.rotation.x = rotorAngleRef.current;
    }
  });

  if (!loaded) {
    return (
      <EvMotorMesh
        simStateRef={simStateRef}
        timeScale={timeScale}
        paused={paused}
        cutaway={cutaway}
        positionX={positionX}
        peakTorqueNm={peakTorqueNm}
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
