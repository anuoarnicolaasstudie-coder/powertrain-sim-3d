import type { DrivetrainLayout, SimInputs, SimState, VehiclePreset } from '../types/powertrain';
import { sampleTorqueNm } from './torqueCurves';
import { computeEquivalentMassKg } from './inertia';
import { computeMaxTractiveForceN } from './traction';

export const GRAVITY_MS2 = 9.81;
export const AIR_DENSITY_KGM3 = 1.225;
export const MAX_DT_SEC = 0.05;

export function rpmToRadPerSec(rpm: number): number {
  return (2 * Math.PI * rpm) / 60;
}

export function radPerSecToRpm(omegaRadS: number): number {
  return (omegaRadS * 60) / (2 * Math.PI);
}

function posOverride(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

function nonNegOverride(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

export function resolveVehicleParams(preset: VehiclePreset, inputs: SimInputs) {
  const massKg = posOverride(inputs.overrides?.massKg, preset.massKg);
  const finalDriveRatio = posOverride(inputs.overrides?.finalDriveRatio, preset.finalDriveRatio);
  const dragCoeff = nonNegOverride(inputs.overrides?.dragCoeff, preset.dragCoeff);
  const frontalAreaM2 = posOverride(inputs.overrides?.frontalAreaM2, preset.frontalAreaM2);
  const tireFrictionCoeff = posOverride(
    inputs.overrides?.tireFrictionCoeff,
    preset.tireFrictionCoeff ?? 0.95,
  );
  const drivetrainLayout: DrivetrainLayout = preset.drivetrainLayout ?? 'RWD';
  const wheelbaseM = preset.wheelbaseM ?? 2.65;
  const cgHeightM = preset.cgHeightM ?? 0.52;
  const frontWeightFraction = preset.frontWeightFraction ?? 0.52;
  const engineInertiaKgM2 = preset.engineInertiaKgM2 ?? (preset.mode === 'EV' ? 0.06 : 0.18);
  const wheelInertiaKgM2 = preset.wheelInertiaKgM2 ?? 3.2;
  const baseBrakingNm = preset.engineBrakingNm ?? (preset.mode === 'EV' ? 120 : 28);

  return {
    massKg,
    finalDriveRatio,
    dragCoeff,
    frontalAreaM2,
    tireFrictionCoeff,
    drivetrainLayout,
    wheelbaseM,
    cgHeightM,
    frontWeightFraction,
    engineInertiaKgM2,
    wheelInertiaKgM2,
    baseBrakingNm,
  };
}

export function computePowertrainStep(
  preset: VehiclePreset,
  inputs: SimInputs,
  currentSpeedMs: number,
  dt: number,
  prevAccelMs2 = 0,
): SimState {
  const p = resolveVehicleParams(preset, inputs);
  const safeSpeedMs = Math.max(0, Number.isFinite(currentSpeedMs) ? currentSpeedMs : 0);
  const safeDt = Math.max(0, Math.min(Number.isFinite(dt) ? dt : 0, MAX_DT_SEC));
  const throttle = Math.max(0, Math.min(1, Number.isFinite(inputs.throttle) ? inputs.throttle : 0));
  const gradeRad = Number.isFinite(inputs.roadGradeRad) ? inputs.roadGradeRad : 0;

  const maxGearIdx = Math.max(0, preset.gearRatios.length - 1);
  const gearIndex = Math.max(0, Math.min(maxGearIdx, Math.floor(inputs.gearIndex)));
  const gearRatio = preset.gearRatios[gearIndex] ?? 1;
  const totalRatio = gearRatio * p.finalDriveRatio;

  const equivalentMassKg = computeEquivalentMassKg(
    p.massKg,
    preset.wheelRadiusM,
    totalRatio,
    preset.drivelineEfficiency,
    p.wheelInertiaKgM2,
    p.engineInertiaKgM2,
  );

  const evaluateAt = (v: number, aPrev: number): SimState => {
    const wheelOmegaRadS = v / preset.wheelRadiusM;
    const kinematicOmegaE = wheelOmegaRadS * totalRatio;
    const kinematicRpm = radPerSecToRpm(kinematicOmegaE);

    const clutchSlipping = preset.mode === 'ICE' && kinematicRpm < preset.idleRpm;
    const engineRpm = clutchSlipping ? preset.idleRpm : kinematicRpm;
    const engineOmegaRadS = clutchSlipping ? rpmToRadPerSec(engineRpm) : kinematicOmegaE;
    const revLimited = engineRpm >= preset.redlineRpm;

    let engineTorqueNm = 0;
    let engineBrakingTorqueNm = 0;

    if (throttle === 0 && v > 0.2) {
      const speedRamp = Math.min(1, (v - 0.2) / 0.8);
      const rpmScale =
        preset.mode === 'EV'
          ? 1
          : 0.25 + 0.75 * Math.min(1, engineRpm / Math.max(1, preset.redlineRpm));
      engineBrakingTorqueNm = p.baseBrakingNm * speedRamp * rpmScale;
      engineTorqueNm = -engineBrakingTorqueNm;
    } else if (!revLimited) {
      engineTorqueNm = sampleTorqueNm(engineRpm, preset.torqueCurve, throttle);
    }

    const enginePowerW = engineTorqueNm * engineOmegaRadS;
    const rawWheelTorqueNm = engineTorqueNm * totalRatio * preset.drivelineEfficiency;
    const rawTractiveForceN = rawWheelTorqueNm / preset.wheelRadiusM;

    const maxTractiveForceN = computeMaxTractiveForceN({
      massKg: p.massKg,
      gravityMs2: GRAVITY_MS2,
      gradeRad,
      drivetrainLayout: p.drivetrainLayout,
      wheelbaseM: p.wheelbaseM,
      cgHeightM: p.cgHeightM,
      frontWeightFraction: p.frontWeightFraction,
      tireFrictionCoeff: p.tireFrictionCoeff,
      prevAccelMs2: aPrev,
    });

    let tractiveForceN = rawTractiveForceN;
    let tractionLimited = false;
    if (rawTractiveForceN > maxTractiveForceN) {
      tractiveForceN = maxTractiveForceN;
      tractionLimited = true;
    } else if (rawTractiveForceN < -maxTractiveForceN) {
      tractiveForceN = -maxTractiveForceN;
      tractionLimited = true;
    }
    const wheelTorqueNm = tractiveForceN * preset.wheelRadiusM;

    const maxRollingResistanceN =
      preset.rollingResistanceCoeff * p.massKg * GRAVITY_MS2 * Math.cos(gradeRad);
    const aeroDragN =
      0.5 * AIR_DENSITY_KGM3 * p.dragCoeff * p.frontalAreaM2 * v * v;
    const gradeForceN = p.massKg * GRAVITY_MS2 * Math.sin(gradeRad);

    let rollingResistanceN = maxRollingResistanceN;
    if (v === 0) {
      const drivingForceN = tractiveForceN - gradeForceN;
      if (Math.abs(drivingForceN) <= maxRollingResistanceN) {
        rollingResistanceN = drivingForceN;
      } else {
        rollingResistanceN = drivingForceN > 0 ? maxRollingResistanceN : -maxRollingResistanceN;
      }
    }

    const totalResistanceN = rollingResistanceN + aeroDragN + gradeForceN;
    const netForceN = tractiveForceN - totalResistanceN;
    const accelerationMs2 = netForceN / equivalentMassKg;

    return {
      speedMs: v,
      accelerationMs2,
      equivalentMassKg,
      engineRpm,
      engineOmegaRadS,
      engineTorqueNm,
      engineBrakingTorqueNm,
      enginePowerW,
      gearIndex,
      gearRatio,
      finalDriveRatio: p.finalDriveRatio,
      totalRatio,
      wheelOmegaRadS,
      wheelTorqueNm,
      maxTractiveForceN,
      tractionLimited,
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
  };

  if (safeDt === 0) {
    return evaluateAt(safeSpeedMs, prevAccelMs2);
  }

  // 4th-order Runge-Kutta (RK4) velocity integration
  const s1 = evaluateAt(safeSpeedMs, prevAccelMs2);
  const v2 = Math.max(0, safeSpeedMs + 0.5 * safeDt * s1.accelerationMs2);
  const s2 = evaluateAt(v2, s1.accelerationMs2);
  const v3 = Math.max(0, safeSpeedMs + 0.5 * safeDt * s2.accelerationMs2);
  const s3 = evaluateAt(v3, s2.accelerationMs2);
  const v4 = Math.max(0, safeSpeedMs + safeDt * s3.accelerationMs2);
  const s4 = evaluateAt(v4, s3.accelerationMs2);

  const aAvg =
    (s1.accelerationMs2 + 2 * s2.accelerationMs2 + 2 * s3.accelerationMs2 + s4.accelerationMs2) / 6;
  const nextSpeedMs = Math.max(0, safeSpeedMs + safeDt * aAvg);

  return evaluateAt(nextSpeedMs, aAvg);
}
