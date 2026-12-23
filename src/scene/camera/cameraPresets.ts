import * as THREE from 'three';
import type { PowertrainMode } from '../../types/powertrain';
import type { CameraPose } from './freeCamera';

export type CameraPresetId = 'iso' | 'engine' | 'valvetrain' | 'turbo' | 'gearbox' | 'axle' | 'chassis';

/** Requested view: a preset, or `null` once the user has moved the camera freely. New object = go there again. */
export interface CameraView {
  id: CameraPresetId | null;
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
): CameraPose {
  const dx = exploded ? 0.49 : 0;
  if (id === 'valvetrain') {
    return mode === 'EV'
      ? { position: new THREE.Vector3(2.85 + dx, 1.92, 1.75), target: new THREE.Vector3(1.75 + dx, 0.96, 0) }
      : { position: new THREE.Vector3(2.55 + dx, 1.82, 1.15), target: new THREE.Vector3(1.75 + dx, 1.38, 0) };
  }
  if (id === 'turbo') {
    return {
      position: new THREE.Vector3(2.75 + dx, 1.62, exploded ? -2.35 : -1.95),
      target: new THREE.Vector3(1.74 + dx, 1.08, exploded ? -0.72 : -0.42),
    };
  }
  if (id === 'engine') {
    return { position: new THREE.Vector3(3.35 + dx, 1.85, 2.25), target: new THREE.Vector3(1.75 + dx, 0.96, 0) };
  }
  if (id === 'gearbox') {
    return {
      position: new THREE.Vector3(1.45 + dx * 0.42, 1.4, 2.25),
      target: new THREE.Vector3(0.55 + dx * 0.42, 0.58, 0),
    };
  }
  if (id === 'axle') {
    return { position: new THREE.Vector3(-3.75 - dx, 2.05, 2.95), target: new THREE.Vector3(-1.75 - dx, 0.48, 0) };
  }
  if (id === 'chassis') {
    return { position: new THREE.Vector3(5.85, 2.65, 6.4), target: new THREE.Vector3(0.55, 0.58, 0) };
  }
  if (exploded) return { position: new THREE.Vector3(6.6, 3.5, 6.7), target: new THREE.Vector3(0.5, 0.72, 0) };
  return { position: new THREE.Vector3(5.5, 3.2, 5.9), target: new THREE.Vector3(0, 0.62, 0) };
}
