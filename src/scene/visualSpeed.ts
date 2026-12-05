const BASE_VISUAL_SCALE = 0.08;
const MAX_VISUAL_ENGINE_OMEGA = 24;

export interface VisualOmegas {
  engineVis: number;
  driveshaftVis: number;
  wheelVis: number;
}

/**
 * Scales SI angular velocities into readable frame-rate-safe visual speeds
 * while preserving exact mechanical ratios across engine, driveshaft, and wheels.
 */
export function computeVisualOmegas(
  engineOmegaRadS: number,
  gearRatio: number,
  wheelOmegaRadS: number,
  timeScale: number,
  paused: boolean,
): VisualOmegas {
  if (paused) {
    return { engineVis: 0, driveshaftVis: 0, wheelVis: 0 };
  }

  const rawEngine = engineOmegaRadS * BASE_VISUAL_SCALE;
  const clampFactor =
    rawEngine > MAX_VISUAL_ENGINE_OMEGA ? MAX_VISUAL_ENGINE_OMEGA / rawEngine : 1;
  const scale = BASE_VISUAL_SCALE * timeScale * clampFactor;

  const safeGearRatio = Math.max(0.1, gearRatio);
  return {
    engineVis: engineOmegaRadS * scale,
    driveshaftVis: (engineOmegaRadS / safeGearRatio) * scale,
    wheelVis: wheelOmegaRadS * scale,
  };
}
