import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { PowertrainMode } from '../../types/powertrain';

export type CameraPresetId = 'iso' | 'engine' | 'valvetrain' | 'turbo' | 'gearbox' | 'axle' | 'chassis';

export interface CameraGoal {
  pos: THREE.Vector3;
  target: THREE.Vector3;
}

export const CAMERA_PRESET_LABELS: Array<[CameraPresetId, string]> = [
  ['iso', 'Iso'],
  ['engine', 'Engine'],
  ['valvetrain', 'Head'],
  ['turbo', 'Turbo'],
  ['gearbox', 'Gearbox'],
  ['axle', 'Axle'],
  ['chassis', 'Chassis'],
];

export function getPresetGoal(
  id: CameraPresetId,
  exploded: boolean,
  mode: PowertrainMode,
): CameraGoal {
  const dx = exploded ? 0.49 : 0;
  if (id === 'valvetrain') {
    return mode === 'EV'
      ? { pos: new THREE.Vector3(2.85 + dx, 1.92, 1.75), target: new THREE.Vector3(1.75 + dx, 0.96, 0) }
      : { pos: new THREE.Vector3(2.55 + dx, 1.82, 1.15), target: new THREE.Vector3(1.75 + dx, 1.38, 0) };
  }
  if (id === 'turbo') {
    return {
      pos: new THREE.Vector3(2.75 + dx, 1.62, exploded ? -2.35 : -1.95),
      target: new THREE.Vector3(1.74 + dx, 1.08, exploded ? -0.72 : -0.42),
    };
  }
  if (id === 'engine') {
    return { pos: new THREE.Vector3(3.35 + dx, 1.85, 2.25), target: new THREE.Vector3(1.75 + dx, 0.96, 0) };
  }
  if (id === 'gearbox') {
    return {
      pos: new THREE.Vector3(1.45 + dx * 0.42, 1.4, 2.25),
      target: new THREE.Vector3(0.55 + dx * 0.42, 0.58, 0),
    };
  }
  if (id === 'axle') {
    return { pos: new THREE.Vector3(-3.75 - dx, 2.05, 2.95), target: new THREE.Vector3(-1.75 - dx, 0.48, 0) };
  }
  if (id === 'chassis') {
    return { pos: new THREE.Vector3(5.85, 2.65, 6.4), target: new THREE.Vector3(0.55, 0.58, 0) };
  }
  if (exploded) return { pos: new THREE.Vector3(6.6, 3.5, 6.7), target: new THREE.Vector3(0.5, 0.72, 0) };
  return { pos: new THREE.Vector3(5.5, 3.2, 5.9), target: new THREE.Vector3(0, 0.62, 0) };
}

export function CameraRig({
  goalRef,
  controlsRef,
}: {
  goalRef: React.MutableRefObject<CameraGoal | null>;
  controlsRef: React.MutableRefObject<OrbitControlsImpl | null>;
}) {
  const { camera } = useThree();

  useFrame((_, rawDelta) => {
    const goal = goalRef.current;
    const ctrl = controlsRef.current;
    if (!goal || !ctrl) return;

    const alpha = 1 - Math.exp(-Math.min(rawDelta, 0.05) * 8);
    camera.position.lerp(goal.pos, alpha);
    ctrl.target.lerp(goal.target, alpha);
    ctrl.update();

    if (
      camera.position.distanceTo(goal.pos) < 0.02 &&
      ctrl.target.distanceTo(goal.target) < 0.02
    ) {
      camera.position.copy(goal.pos);
      ctrl.target.copy(goal.target);
      ctrl.update();
      goalRef.current = null;
    }
  });

  return null;
}
