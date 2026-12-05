import type { SimInputs, SimState, VehiclePreset } from '../types/powertrain';
import { sampleTorqueNm } from './torqueCurves';

export const GRAVITY_MS2 = 9.81;
export const AIR_DENSITY_KGM3 = 1.225;
export const MAX_DT_SEC = 0.05;

export function rpmToRadPerSec(rpm: number): number {
  return (2 * Math.PI * rpm) / 60;
}

export function radPerSecToRpm(omegaRadS: number): number {
  return (omegaRadS * 60) / (2 * Math.PI);
}

function resolvePositiveOverride(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

function resolveNonNegativeOverride(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

export function computePowertrainStep(
  preset: VehiclePreset,
  inputs: SimInputs,
  currentSpeedMs: number,
  dt: number,
): SimState {
  const massKg = resolvePositiveOverride(inputs.overrides?.massKg, preset.massKg);
  const finalDriveRatio = resolvePositiveOverride(
    inputs.overrides?.finalDriveRatio,
    preset.finalDriveRatio,
  );
  const dragCoeff = resolveNonNegativeOverride(inputs.overrides?.dragCoeff, preset.dragCoeff);
  const frontalAreaM2 = resolvePositiveOverride(
    inputs.overrides?.frontalAreaM2,
    preset.frontalAreaM2,
  );

  const safeSpeedMs = Math.max(0, Number.isFinite(currentSpeedMs) ? currentSpeedMs : 0);
  const safeDt = Math.max(0, Math.min(Number.isFinite(dt) ? dt : 0, MAX_DT_SEC));
  const throttle = Math.max(0, Math.min(1, Number.isFinite(inputs.throttle) ? inputs.throttle : 0));

  const maxGearIdx = Math.max(0, preset.gearRatios.length - 1);
  const gearIndex = Math.max(0, Math.min(maxGearIdx, Math.floor(inputs.gearIndex)));
  const gearRatio = preset.gearRatios[gearIndex] ?? 1;
  const totalRatio = gearRatio * finalDriveRatio;

  const wheelOmegaRadS = safeSpeedMs / preset.wheelRadiusM;
  const kinematicOmegaE = wheelOmegaRadS * totalRatio;
  const kinematicRpm = radPerSecToRpm(kinematicOmegaE);

  // ICE launch uses a clutch-slip idle floor so v=0 does not stall to 0 N*m.
  const clutchSlipping = preset.mode === 'ICE' && kinematicRpm < preset.idleRpm;
  const engineRpm = clutchSlipping ? preset.idleRpm : kinematicRpm;
  const engineOmegaRadS = clutchSlipping ? rpmToRadPerSec(engineRpm) : kinematicOmegaE;

  const revLimited = engineRpm >= preset.redlineRpm;
  const engineTorqueNm = revLimited
    ? 0
    : sampleTorqueNm(engineRpm, preset.torqueCurve, throttle);
  const enginePowerW = engineTorqueNm * engineOmegaRadS;

  const wheelTorqueNm = engineTorqueNm * totalRatio * preset.drivelineEfficiency;
  const tractiveForceN = wheelTorqueNm / preset.wheelRadiusM;

  const gradeRad = Number.isFinite(inputs.roadGradeRad) ? inputs.roadGradeRad : 0;
  const maxRollingResistanceN =
    preset.rollingResistanceCoeff * massKg * GRAVITY_MS2 * Math.cos(gradeRad);
  const aeroDragN =
    0.5 * AIR_DENSITY_KGM3 * dragCoeff * frontalAreaM2 * safeSpeedMs * safeSpeedMs;
  const gradeForceN = massKg * GRAVITY_MS2 * Math.sin(gradeRad);

  // Rolling resistance is dissipative: at v = 0, static rolling friction balances
  // driving/grade load up to ±maxRollingResistanceN so a parked vehicle has a = 0.
  let rollingResistanceN = maxRollingResistanceN;
  if (safeSpeedMs === 0) {
    const drivingForceN = tractiveForceN - gradeForceN;
    if (Math.abs(drivingForceN) <= maxRollingResistanceN) {
      rollingResistanceN = drivingForceN;
    } else {
      rollingResistanceN = drivingForceN > 0 ? maxRollingResistanceN : -maxRollingResistanceN;
    }
  }

  const totalResistanceN = rollingResistanceN + aeroDragN + gradeForceN;
  const netForceN = tractiveForceN - totalResistanceN;
  const accelerationMs2 = netForceN / massKg;
  const nextSpeedMs = Math.max(0, safeSpeedMs + accelerationMs2 * safeDt);

  return {
    speedMs: nextSpeedMs,
    accelerationMs2,
    engineRpm,
    engineOmegaRadS,
    engineTorqueNm,
    enginePowerW,
    gearIndex,
    gearRatio,
    finalDriveRatio,
    totalRatio,
    wheelOmegaRadS,
    wheelTorqueNm,
    revLimited,
    clutchSlipping,
    forces: {
      tractiveForceN,
      rollingResistanceN,
      aeroDragN,
      gradeForceN,
      totalResistanceN,
      netForceN,
    },
  };
}
