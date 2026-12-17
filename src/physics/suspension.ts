import type { ChassisDynamicsState } from '../types/powertrain';

export interface ChassisDynamicsInput {
  massKg: number;
  gravityMs2: number;
  gradeRad: number;
  wheelbaseM: number;
  cgHeightM: number;
  frontWeightFraction: number;
  tireFrictionCoeff: number;
  accelMs2: number;
  tractiveForceN: number;
  hydraulicBrakeForceN: number;
  maxTractiveForceN: number;
  maxVehicleGripN: number;
  tractionLimited: boolean;
  speedMs: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Computes dynamic longitudinal weight transfer, suspension compression/rebound,
 * chassis pitch (positive = squat/nose-up on accel, negative = dive/nose-down
 * on braking), and longitudinal tire slip ratio.
 */
export function computeChassisDynamics(p: ChassisDynamicsInput): ChassisDynamicsState {
  const totalNormalN = Math.max(1, p.massKg * p.gravityMs2 * Math.cos(p.gradeRad));
  const deltaFz = p.wheelbaseM > 0 ? (p.massKg * p.accelMs2 * p.cgHeightM) / p.wheelbaseM : 0;

  const frontNormalForceN = clamp(p.frontWeightFraction * totalNormalN - deltaFz, 0, totalNormalN);
  const rearNormalForceN = clamp((1 - p.frontWeightFraction) * totalNormalN + deltaFz, 0, totalNormalN);
  const frontLoadFraction = frontNormalForceN / totalNormalN;
  const rearLoadFraction = rearNormalForceN / totalNormalN;

  const bounceHz = p.tireFrictionCoeff > 1.05 ? 1.8 : 1.35;
  const omegaN = 2 * Math.PI * bounceHz;
  const kFront = Math.max(20_000, p.frontWeightFraction * p.massKg * omegaN * omegaN);
  const kRear = Math.max(20_000, (1 - p.frontWeightFraction) * p.massKg * omegaN * omegaN);

  const frontCompM = clamp(-deltaFz / kFront, -0.065, 0.065);
  const rearCompM = clamp(deltaFz / kRear, -0.065, 0.065);
  const pitchRad = p.wheelbaseM > 0 ? Math.atan2(rearCompM - frontCompM, p.wheelbaseM) : 0;

  const netTireForceN = p.tractiveForceN - p.hydraulicBrakeForceN;
  const gripScaleN =
    netTireForceN >= 0 ? Math.max(1, p.maxTractiveForceN) : Math.max(1, p.maxVehicleGripN);
  const util = clamp(netTireForceN / gripScaleN, -1, 1);
  const absUtil = Math.abs(util);
  const rawSlip =
    absUtil < 0.85
      ? 0.08 * util
      : Math.sign(util) * (0.068 + 0.14 * ((absUtil - 0.85) / 0.15));

  let tireSlipRatio = rawSlip;
  if (p.speedMs < 0.05 && Math.abs(netTireForceN) < 10) {
    tireSlipRatio = 0;
  } else if (p.tractionLimited) {
    tireSlipRatio = Math.sign(util) * Math.max(Math.abs(rawSlip), 0.2);
  }

  return {
    frontLoadFraction,
    rearLoadFraction,
    frontNormalForceN,
    rearNormalForceN,
    pitchRad,
    frontCompM,
    rearCompM,
    tireSlipRatio,
  };
}
