import type { TurboState, VehiclePreset } from '../types/powertrain';

export const TURBO_MAX_RPM = 170_000;
const TURBO_IDLE_RPM = 15_000;
const TURBO_RATED_RPM = 155_000;
const AMBIENT_TEMP_C = 22.0;
const AMBIENT_TEMP_K = AMBIENT_TEMP_C + 273.15;
const ATM_PRESSURE_PA = 101_325;
const GAMMA_AIR = 1.4;
const COMPRESSOR_EFF = 0.74;
const INTERCOOLER_EFF = 0.72;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function rpmToOmega(rpm: number): number {
  return (2 * Math.PI * rpm) / 60;
}

function omegaToRpm(omegaRadS: number): number {
  return (omegaRadS * 60) / (2 * Math.PI);
}

const TURBO_IDLE_OMEGA = rpmToOmega(TURBO_IDLE_RPM);
const TURBO_RATED_OMEGA = rpmToOmega(TURBO_RATED_RPM);
const TURBO_MAX_OMEGA = rpmToOmega(TURBO_MAX_RPM);

export function getBoostMaxPa(preset: VehiclePreset): number {
  if (preset.mode !== 'ICE') return 0;
  const raw = preset.iceGeometry?.boostMaxPa ?? 0;
  return Number.isFinite(raw) && raw > 0 ? raw : 0;
}

function computeTurboTarget(
  engineRpm: number,
  throttle: number,
): { omegaTarget: number; exhaustDemand: number } {
  const rpmFrac = clamp((engineRpm - 650) / 2350, 0, 1.35);
  const loadFrac = Math.pow(clamp(throttle, 0, 1), 0.85);
  const exhaustDemand = rpmFrac * loadFrac;
  const targetBoostFrac = clamp(exhaustDemand, 0, 1);
  const omegaTarget =
    TURBO_IDLE_OMEGA + (TURBO_RATED_OMEGA - TURBO_IDLE_OMEGA) * Math.sqrt(targetBoostFrac);
  return { omegaTarget, exhaustDemand };
}

export function evaluateTurboFromOmega(
  omegaRadS: number,
  boostMaxPa: number,
  exhaustDemand = 0,
  throttle = 0,
): TurboState {
  if (boostMaxPa <= 0) {
    return {
      enabled: false,
      turboOmegaRadS: 0,
      turboRpm: 0,
      boostPressurePa: 0,
      boostMaxPa: 0,
      wastegateDuty: 0,
      chargeAirTempC: AMBIENT_TEMP_C,
      boostTorqueFactor: 1,
    };
  }

  const clampedOmega = clamp(omegaRadS, 0, TURBO_MAX_OMEGA);
  const turboRpm = clamp(omegaToRpm(clampedOmega), 0, TURBO_MAX_RPM);
  const speedRatio = clamp(
    (clampedOmega - TURBO_IDLE_OMEGA) / Math.max(1, TURBO_RATED_OMEGA - TURBO_IDLE_OMEGA),
    0,
    1.15,
  );
  const rawBoostPa = boostMaxPa * speedRatio * speedRatio;
  const boostPressurePa = clamp(rawBoostPa, 0, boostMaxPa);

  const wastegateDuty =
    throttle > 0.2
      ? clamp(
          Math.max(0, exhaustDemand - 1.0) * 0.8 +
            Math.max(0, (rawBoostPa - 0.92 * boostMaxPa) / (0.1 * boostMaxPa)),
          0,
          1,
        )
      : 0;

  const pressureRatio = (ATM_PRESSURE_PA + boostPressurePa) / ATM_PRESSURE_PA;
  const tCompOutK =
    AMBIENT_TEMP_K *
    (1 + (Math.pow(pressureRatio, (GAMMA_AIR - 1) / GAMMA_AIR) - 1) / COMPRESSOR_EFF);
  const tChargeK = tCompOutK - INTERCOOLER_EFF * (tCompOutK - AMBIENT_TEMP_K);
  const chargeAirTempC = tChargeK - 273.15;

  const baseNaFraction = Math.max(
    0.45,
    Math.min(1.0, ATM_PRESSURE_PA / (ATM_PRESSURE_PA + 0.62 * boostMaxPa)),
  );
  const boostFrac = clamp(boostPressurePa / boostMaxPa, 0, 1);
  const boostTorqueFactor = baseNaFraction + (1 - baseNaFraction) * boostFrac;

  return {
    enabled: true,
    turboOmegaRadS: clampedOmega,
    turboRpm,
    boostPressurePa,
    boostMaxPa,
    wastegateDuty,
    chargeAirTempC,
    boostTorqueFactor,
  };
}

export function createInitialTurboState(
  preset: VehiclePreset,
  steadyAt?: { engineRpm: number; throttle: number },
): TurboState {
  const boostMaxPa = getBoostMaxPa(preset);
  if (boostMaxPa <= 0) {
    return evaluateTurboFromOmega(0, 0, 0, 0);
  }
  if (steadyAt) {
    const { omegaTarget, exhaustDemand } = computeTurboTarget(
      steadyAt.engineRpm,
      steadyAt.throttle,
    );
    return evaluateTurboFromOmega(omegaTarget, boostMaxPa, exhaustDemand, steadyAt.throttle);
  }
  return evaluateTurboFromOmega(TURBO_IDLE_OMEGA, boostMaxPa, 0, 0);
}

/**
 * Integrates dω_turbo/dt = (ω_target - ω_turbo) / τ_spool via RK4 over dtSec.
 */
export function stepTurboState(
  preset: VehiclePreset,
  prev: TurboState,
  engineRpm: number,
  throttle: number,
  dtSec: number,
): TurboState {
  const boostMaxPa = getBoostMaxPa(preset);
  if (boostMaxPa <= 0) {
    return evaluateTurboFromOmega(0, 0, 0, 0);
  }

  const dt = Math.max(0, Math.min(dtSec, 0.25));
  const { omegaTarget, exhaustDemand } = computeTurboTarget(engineRpm, throttle);
  if (dt === 0) {
    return evaluateTurboFromOmega(prev.turboOmegaRadS, boostMaxPa, exhaustDemand, throttle);
  }

  const rhs = (omega: number): number => {
    const tau =
      omega < omegaTarget
        ? 0.85 - 0.45 * clamp(engineRpm / 5000, 0, 1)
        : 0.22;
    return (omegaTarget - omega) / tau;
  };

  const w0 = prev.turboOmegaRadS > 0 ? prev.turboOmegaRadS : TURBO_IDLE_OMEGA;
  const k1 = rhs(w0);
  const k2 = rhs(w0 + 0.5 * dt * k1);
  const k3 = rhs(w0 + 0.5 * dt * k2);
  const k4 = rhs(w0 + dt * k3);
  const nextOmega = clamp(w0 + (dt / 6) * (k1 + 2 * k2 + 2 * k3 + k4), TURBO_IDLE_OMEGA, TURBO_MAX_OMEGA);

  return evaluateTurboFromOmega(nextOmega, boostMaxPa, exhaustDemand, throttle);
}
