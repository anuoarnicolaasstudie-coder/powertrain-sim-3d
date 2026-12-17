import type { BrakeState, VehiclePreset } from '../types/powertrain';
import { sampleTorqueNm } from './torqueCurves';

export const AMBIENT_DISC_TEMP_C = 25.0;
// Lumped swept friction-ring capacitance (~3.37 kg ventilated cast-iron ring * 460 J/(kg*K))
const DISC_HEAT_CAPACITANCE_JK = 1550.0;
// ~68% front brake bias split evenly across L/R front rotors
const FRONT_ROTOR_HEAT_SHARE = 0.34;
const STEFAN_BOLTZMANN = 5.670374e-8;
const DISC_EMISSIVITY = 0.65;
const DISC_RAD_AREA_M2 = 0.095;
const DISC_CONV_AREA_M2 = 0.14;

export interface BrakeStepInput {
  brakePedal: number;
  speedMs: number;
  engineRpm: number;
  engineOmegaRadS: number;
  totalRatio: number;
  throttle: number;
  coastBrakingTorqueNm: number;
  maxDrivenAxleGripN: number;
  maxVehicleGripN: number;
  discTempC: number;
}

export interface BrakeStepResult {
  brakes: BrakeState;
  requestedBrakeForceN: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function computeBrakeStep(
  preset: VehiclePreset,
  input: BrakeStepInput,
): BrakeStepResult {
  const pedal = clamp(Number.isFinite(input.brakePedal) ? input.brakePedal : 0, 0, 1);
  const v = Math.max(0, input.speedMs);
  const speedRamp = v > 0.05 ? Math.min(1, (v - 0.05) / 0.35) : 0;
  const requestedBrakeForceN = pedal * Math.max(0, input.maxVehicleGripN);
  const dynamicDemandN = requestedBrakeForceN * speedRamp;
  const drivelineDenom = input.totalRatio * preset.drivelineEfficiency;

  let regenBrakeForceN = 0;
  let regenTorqueNm = 0;
  let regenPowerW = 0;
  let hydraulicBrakeForceN = dynamicDemandN;

  if (preset.mode === 'EV' && input.throttle === 0 && v > 0.2 && drivelineDenom > 0) {
    const regenFade = Math.min(1, (v - 0.2) / 2.0);
    const peakMotorNm = sampleTorqueNm(input.engineRpm, preset.torqueCurve, 1.0);
    const maxMotorForceN = (peakMotorNm * regenFade * drivelineDenom) / preset.wheelRadiusM;
    const maxRegenForceN = Math.min(maxMotorForceN, Math.max(0, input.maxDrivenAxleGripN) * 0.92);
    const coastForceN = Math.min(
      maxRegenForceN,
      (Math.max(0, input.coastBrakingTorqueNm) * drivelineDenom) / preset.wheelRadiusM,
    );
    const pedalRegenForceN = Math.min(dynamicDemandN, Math.max(0, maxRegenForceN - coastForceN));
    regenBrakeForceN = coastForceN + pedalRegenForceN;
    hydraulicBrakeForceN = Math.max(0, dynamicDemandN - pedalRegenForceN);
    regenTorqueNm = (regenBrakeForceN * preset.wheelRadiusM) / drivelineDenom;
    regenPowerW = regenTorqueNm * Math.max(0, input.engineOmegaRadS);
  }

  const totalBrakeForceN = hydraulicBrakeForceN + regenBrakeForceN;
  const hydraulicPowerW = hydraulicBrakeForceN * v;

  return {
    brakes: {
      brakePedal: pedal,
      totalBrakeForceN,
      hydraulicBrakeForceN,
      regenBrakeForceN,
      regenTorqueNm,
      regenPowerW,
      hydraulicPowerW,
      discTempC: clamp(input.discTempC, AMBIENT_DISC_TEMP_C, 950),
    },
    requestedBrakeForceN,
  };
}

/**
 * Steps lumped brake rotor thermal state (hydraulic friction heating minus
 * speed-dependent convective cooling and T^4 Stefan-Boltzmann radiation).
 */
export function stepDiscTemperatureC(
  prevTempC: number,
  hydraulicPowerW: number,
  speedMs: number,
  dtSec: number,
): number {
  const dt = Math.max(0, Math.min(dtSec, 0.25));
  const tC = clamp(Number.isFinite(prevTempC) ? prevTempC : AMBIENT_DISC_TEMP_C, AMBIENT_DISC_TEMP_C, 950);
  if (dt === 0) return tC;

  const hConv = 18.0 + 3.2 * Math.max(0, speedMs);
  const pConvW = hConv * DISC_CONV_AREA_M2 * Math.max(0, tC - AMBIENT_DISC_TEMP_C);
  const tK = tC + 273.15;
  const tAmbK = AMBIENT_DISC_TEMP_C + 273.15;
  const pRadW =
    DISC_EMISSIVITY *
    STEFAN_BOLTZMANN *
    DISC_RAD_AREA_M2 *
    (Math.pow(tK, 4) - Math.pow(tAmbK, 4));
  const pHeatW = FRONT_ROTOR_HEAT_SHARE * Math.max(0, hydraulicPowerW);

  const nextC = tC + ((pHeatW - pConvW - pRadW) / DISC_HEAT_CAPACITANCE_JK) * dt;
  return clamp(nextC, AMBIENT_DISC_TEMP_C, 950);
}
