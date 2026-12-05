import type { DrivetrainLayout } from '../types/powertrain';

export interface TractionParams {
  massKg: number;
  gravityMs2: number;
  gradeRad: number;
  drivetrainLayout: DrivetrainLayout;
  wheelbaseM: number;
  cgHeightM: number;
  frontWeightFraction: number;
  tireFrictionCoeff: number;
  prevAccelMs2: number;
}

/**
 * Computes maximum tire-limited tractive force F_t_max (N) on the driven axle(s),
 * accounting for road grade normal load reduction cos(alpha) and longitudinal
 * weight transfer deltaFz = (m * a_prev * h_cg) / L.
 */
export function computeMaxTractiveForceN(p: TractionParams): number {
  const totalNormalN = Math.max(0, p.massKg * p.gravityMs2 * Math.cos(p.gradeRad));
  const mu = Math.max(0, p.tireFrictionCoeff);
  if (totalNormalN === 0 || mu === 0) return 0;

  if (p.drivetrainLayout === 'AWD') {
    return mu * totalNormalN;
  }

  const staticFrac =
    p.drivetrainLayout === 'FWD' ? p.frontWeightFraction : 1 - p.frontWeightFraction;
  const deltaFz = p.wheelbaseM > 0 ? (p.massKg * p.prevAccelMs2 * p.cgHeightM) / p.wheelbaseM : 0;

  const rawFzDrive =
    p.drivetrainLayout === 'RWD'
      ? staticFrac * totalNormalN + deltaFz
      : staticFrac * totalNormalN - deltaFz;

  const clampedFzDrive = Math.max(0, Math.min(totalNormalN, rawFzDrive));
  return Math.max(0, mu * clampedFzDrive);
}
