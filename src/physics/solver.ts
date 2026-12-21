import type { DrivetrainLayout, SimInputs, SimState, TurboState, VehiclePreset } from '../types/powertrain';
import { AMBIENT_DISC_TEMP_C, computeBrakeStep, stepDiscTemperatureC } from './brakes';
import { limitEvDriveTorqueNm, peakCurvePowerW, type EvLimitState } from './evDerate';
import { computeEquivalentMassKg } from './inertia';
import { computeChassisDynamics } from './suspension';
import { sampleTorqueNm } from './torqueCurves';
import { computeMaxTractiveForceN } from './traction';
import { createInitialTurboState, stepTurboState } from './turbo';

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
  return {
    massKg: posOverride(inputs.overrides?.massKg, preset.massKg),
    finalDriveRatio: posOverride(inputs.overrides?.finalDriveRatio, preset.finalDriveRatio),
    dragCoeff: nonNegOverride(inputs.overrides?.dragCoeff, preset.dragCoeff),
    frontalAreaM2: posOverride(inputs.overrides?.frontalAreaM2, preset.frontalAreaM2),
    tireFrictionCoeff: posOverride(inputs.overrides?.tireFrictionCoeff, preset.tireFrictionCoeff ?? 0.95),
    drivetrainLayout: (preset.drivetrainLayout ?? 'RWD') as DrivetrainLayout,
    wheelbaseM: preset.wheelbaseM ?? 2.65,
    cgHeightM: preset.cgHeightM ?? 0.52,
    frontWeightFraction: preset.frontWeightFraction ?? 0.52,
    engineInertiaKgM2: preset.engineInertiaKgM2 ?? (preset.mode === 'EV' ? 0.06 : 0.18),
    wheelInertiaKgM2: preset.wheelInertiaKgM2 ?? 3.2,
    baseBrakingNm: preset.engineBrakingNm ?? (preset.mode === 'EV' ? 120 : 28),
  };
}

function resolveEngineKinematics(preset: VehiclePreset, speedMs: number, totalRatio: number) {
  const wheelOmegaRadS = speedMs / preset.wheelRadiusM;
  const kinematicOmegaE = wheelOmegaRadS * totalRatio;
  const kinematicRpm = radPerSecToRpm(kinematicOmegaE);
  const clutchSlipping = preset.mode === 'ICE' && kinematicRpm < preset.idleRpm;
  const engineRpm = clutchSlipping ? preset.idleRpm : kinematicRpm;
  const engineOmegaRadS = clutchSlipping ? rpmToRadPerSec(engineRpm) : kinematicOmegaE;
  return { wheelOmegaRadS, engineRpm, engineOmegaRadS, clutchSlipping, revLimited: engineRpm >= preset.redlineRpm };
}

export function computePowertrainStep(
  preset: VehiclePreset,
  inputs: SimInputs,
  currentSpeedMs: number,
  dt: number,
  prevAccelMs2 = 0,
  prevState?: Pick<SimState, 'turbo' | 'brakes'>,
  /** Live battery charge and motor temperature. Omit for full EV power; ignored for ICE. */
  evLimits?: EvLimitState,
): SimState {
  const p = resolveVehicleParams(preset, inputs);
  const safeSpeedMs = Math.max(0, Number.isFinite(currentSpeedMs) ? currentSpeedMs : 0);
  const safeDt = Math.max(0, Math.min(Number.isFinite(dt) ? dt : 0, MAX_DT_SEC));
  const throttle = Math.max(0, Math.min(1, Number.isFinite(inputs.throttle) ? inputs.throttle : 0));
  const brakePedal = Math.max(0, Math.min(1, Number.isFinite(inputs.brakePedal) ? inputs.brakePedal! : 0));
  const gradeRad = Number.isFinite(inputs.roadGradeRad) ? inputs.roadGradeRad : 0;

  const maxGearIdx = Math.max(0, preset.gearRatios.length - 1);
  const gearIndex = Math.max(0, Math.min(maxGearIdx, Math.floor(inputs.gearIndex)));
  const gearRatio = preset.gearRatios[gearIndex] ?? 1;
  const totalRatio = gearRatio * p.finalDriveRatio;

  const equivalentMassKg = computeEquivalentMassKg(
    p.massKg, preset.wheelRadiusM, totalRatio, preset.drivelineEfficiency, p.wheelInertiaKgM2, p.engineInertiaKgM2,
  );
  const startKin = resolveEngineKinematics(preset, safeSpeedMs, totalRatio);
  const baseTurbo =
    prevState?.turbo ??
    createInitialTurboState(preset, safeDt === 0 ? { engineRpm: startKin.engineRpm, throttle } : undefined);
  const nextTurbo =
    safeDt > 0 ? stepTurboState(preset, baseTurbo, startKin.engineRpm, throttle, safeDt) : baseTurbo;
  const prevDiscTempC = prevState?.brakes?.discTempC ?? AMBIENT_DISC_TEMP_C;

  const evPeakPowerW = preset.mode === 'EV' && evLimits ? peakCurvePowerW(preset.torqueCurve) : 0;

  const evaluateAt = (v: number, aPrev: number, turboSnap: TurboState, discTempC: number): SimState => {
    const { wheelOmegaRadS, engineRpm, engineOmegaRadS, clutchSlipping, revLimited } =
      resolveEngineKinematics(preset, v, totalRatio);

    let engineTorqueNm = 0;
    let engineBrakingTorqueNm = 0;

    if (throttle === 0 && v > 0.2) {
      const speedRamp = Math.min(1, (v - 0.2) / 0.8);
      const rpmScale =
        preset.mode === 'EV' ? 1 : 0.25 + 0.75 * Math.min(1, engineRpm / Math.max(1, preset.redlineRpm));
      engineBrakingTorqueNm = p.baseBrakingNm * speedRamp * rpmScale;
      engineTorqueNm = -engineBrakingTorqueNm;
    } else if (!revLimited && throttle > 0) {
      engineTorqueNm = sampleTorqueNm(engineRpm, preset.torqueCurve, throttle) * turboSnap.boostTorqueFactor;
      if (preset.mode === 'EV' && evLimits) {
        const fullLoadNm = sampleTorqueNm(engineRpm, preset.torqueCurve, 1);
        engineTorqueNm = limitEvDriveTorqueNm(engineTorqueNm, fullLoadNm, engineOmegaRadS, evPeakPowerW, evLimits);
      }
    }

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
    const maxVehicleGripN = Math.max(0, p.tireFrictionCoeff * p.massKg * GRAVITY_MS2 * Math.cos(gradeRad));

    const brakeRes = computeBrakeStep(preset, {
      brakePedal, speedMs: v, engineRpm, engineOmegaRadS, totalRatio, throttle,
      coastBrakingTorqueNm: engineBrakingTorqueNm, maxDrivenAxleGripN: maxTractiveForceN, maxVehicleGripN, discTempC,
    });

    if (preset.mode === 'EV' && throttle === 0 && brakePedal > 0 && v > 0.2) {
      engineBrakingTorqueNm = brakeRes.brakes.regenTorqueNm;
      engineTorqueNm = -brakeRes.brakes.regenTorqueNm;
    }

    const enginePowerW = engineTorqueNm * engineOmegaRadS;
    const rawTractiveForceN = (engineTorqueNm * totalRatio * preset.drivelineEfficiency) / preset.wheelRadiusM;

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

    const maxRollingResistanceN = preset.rollingResistanceCoeff * p.massKg * GRAVITY_MS2 * Math.cos(gradeRad);
    const aeroDragN = 0.5 * AIR_DENSITY_KGM3 * p.dragCoeff * p.frontalAreaM2 * v * v;
    const gradeForceN = p.massKg * GRAVITY_MS2 * Math.sin(gradeRad);

    let rollingResistanceN = maxRollingResistanceN;
    let staticBrakeHoldN = 0;
    if (v === 0) {
      const drivingForceN = tractiveForceN - gradeForceN;
      if (Math.abs(drivingForceN) <= maxRollingResistanceN) {
        rollingResistanceN = drivingForceN;
      } else {
        rollingResistanceN = drivingForceN > 0 ? maxRollingResistanceN : -maxRollingResistanceN;
        const remForceN = drivingForceN - rollingResistanceN;
        staticBrakeHoldN =
          Math.abs(remForceN) <= brakeRes.requestedBrakeForceN
            ? remForceN
            : Math.sign(remForceN) * brakeRes.requestedBrakeForceN;
      }
    }

    const totalResistanceN = rollingResistanceN + aeroDragN + gradeForceN;
    const netForceN =
      v === 0
        ? tractiveForceN - staticBrakeHoldN - totalResistanceN
        : tractiveForceN - brakeRes.brakes.hydraulicBrakeForceN - totalResistanceN;
    const accelerationMs2 = netForceN / equivalentMassKg;

    const chassisDynamics = computeChassisDynamics({
      massKg: p.massKg,
      gravityMs2: GRAVITY_MS2,
      gradeRad,
      wheelbaseM: p.wheelbaseM,
      cgHeightM: p.cgHeightM,
      frontWeightFraction: p.frontWeightFraction,
      tireFrictionCoeff: p.tireFrictionCoeff,
      accelMs2: accelerationMs2,
      tractiveForceN,
      hydraulicBrakeForceN: brakeRes.brakes.hydraulicBrakeForceN,
      maxTractiveForceN,
      maxVehicleGripN,
      tractionLimited,
      speedMs: v,
    });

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
      forces: { tractiveForceN, rollingResistanceN, aeroDragN, gradeForceN, totalResistanceN, netForceN },
      turbo: turboSnap,
      brakes: brakeRes.brakes,
      chassisDynamics,
    };
  };

  if (safeDt === 0) {
    return evaluateAt(safeSpeedMs, prevAccelMs2, nextTurbo, prevDiscTempC);
  }

  const s1 = evaluateAt(safeSpeedMs, prevAccelMs2, nextTurbo, prevDiscTempC);
  const v2 = Math.max(0, safeSpeedMs + 0.5 * safeDt * s1.accelerationMs2);
  const s2 = evaluateAt(v2, s1.accelerationMs2, nextTurbo, prevDiscTempC);
  const v3 = Math.max(0, safeSpeedMs + 0.5 * safeDt * s2.accelerationMs2);
  const s3 = evaluateAt(v3, s2.accelerationMs2, nextTurbo, prevDiscTempC);
  const v4 = Math.max(0, safeSpeedMs + safeDt * s3.accelerationMs2);
  const s4 = evaluateAt(v4, s3.accelerationMs2, nextTurbo, prevDiscTempC);

  const aAvg =
    (s1.accelerationMs2 + 2 * s2.accelerationMs2 + 2 * s3.accelerationMs2 + s4.accelerationMs2) / 6;
  const nextSpeedMs = Math.max(0, safeSpeedMs + safeDt * aAvg);
  const avgHydPowerW = 0.5 * (s1.brakes.hydraulicPowerW + s4.brakes.hydraulicPowerW);
  const nextDiscTempC = stepDiscTemperatureC(prevDiscTempC, avgHydPowerW, 0.5 * (safeSpeedMs + nextSpeedMs), safeDt);

  return evaluateAt(nextSpeedMs, aAvg, nextTurbo, nextDiscTempC);
}
