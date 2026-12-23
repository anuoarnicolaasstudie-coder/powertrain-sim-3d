import type { ThermalState, TorqueCurvePoint } from '../types/powertrain';

export type EvLimitState = Pick<ThermalState, 'batterySoc' | 'coreTempC'>;

/*
 * GUESSED VALUES: the four thresholds below are engineering estimates, not taken from a datasheet
 * or measured on a vehicle. The two zero-power points match the clamps in thermal.ts, so the car
 * cannot keep drawing energy once charge or motor temperature stops moving.
 */
/** Charge fraction below which battery power starts to fall. GUESSED. */
export const SOC_DERATE_START = 0.2;
/** Charge fraction at which battery power reaches zero (the SOC floor in thermal.ts). GUESSED. */
export const SOC_DERATE_END = 0.05;
/** Motor (stator) temperature above which torque starts to fall, deg C. GUESSED. */
export const MOTOR_DERATE_START_C = 110;
/** Motor temperature at which torque reaches zero (the stator ceiling in thermal.ts), deg C. GUESSED. */
export const MOTOR_DERATE_END_C = 145;
/**
 * Fraction of base speed (peak power / full-load torque) below which the battery torque cap stops
 * rising. Near standstill battery power goes into winding heat rather than motion, and without a
 * floor the power / speed cap is unbounded, so torque jumps between steps as the car stops. GUESSED.
 */
export const BATTERY_CAP_MIN_SPEED_FRACTION = 0.05;

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

/** Fraction of peak power the battery can supply: 1 above 20% charge, linear to 0 at 5%. */
export function batteryPowerFactor(batterySoc: number): number {
  if (!Number.isFinite(batterySoc)) return 1;
  return clamp01((batterySoc - SOC_DERATE_END) / (SOC_DERATE_START - SOC_DERATE_END));
}

/** Fraction of full-load torque the motor may produce: 1 below 110 C, linear to 0 at 145 C. */
export function motorTorqueFactor(motorTempC: number): number {
  if (!Number.isFinite(motorTempC)) return 1;
  return clamp01((MOTOR_DERATE_END_C - motorTempC) / (MOTOR_DERATE_END_C - MOTOR_DERATE_START_C));
}

/** Peak mechanical power (W) of a piecewise linear torque curve, including peaks between points. */
export function peakCurvePowerW(curve: readonly TorqueCurvePoint[]): number {
  const radPerSec = (2 * Math.PI) / 60;
  let peakW = 0;
  for (let i = 0; i < curve.length; i += 1) {
    const p0 = curve[i];
    peakW = Math.max(peakW, p0.torqueNm * p0.rpm * radPerSec);
    const p1 = curve[i + 1];
    if (!p1 || p1.rpm <= p0.rpm) continue;
    // Torque is a + b * rpm here, so power is quadratic in rpm with its vertex at -a / 2b.
    const b = (p1.torqueNm - p0.torqueNm) / (p1.rpm - p0.rpm);
    const a = p0.torqueNm - b * p0.rpm;
    const vertexRpm = b < 0 ? -a / (2 * b) : 0;
    if (vertexRpm > p0.rpm && vertexRpm < p1.rpm) {
      peakW = Math.max(peakW, (a + b * vertexRpm) * vertexRpm * radPerSec);
    }
  }
  return peakW;
}

/**
 * Caps requested drive torque (N*m, >= 0). A hot motor lowers the torque ceiling at every speed;
 * a low battery caps power, so launch torque survives until the battery is almost empty.
 * Part-throttle requests below both ceilings are unchanged.
 */
export function limitEvDriveTorqueNm(
  requestedTorqueNm: number,
  fullLoadTorqueNm: number,
  omegaRadS: number,
  peakPowerW: number,
  limits: EvLimitState,
): number {
  const ceilingNm = Math.min(requestedTorqueNm, fullLoadTorqueNm * motorTorqueFactor(limits.coreTempC));
  const socFactor = batteryPowerFactor(limits.batterySoc);
  if (socFactor === 1 || fullLoadTorqueNm <= 0) return ceilingNm;
  const minOmegaRadS = (BATTERY_CAP_MIN_SPEED_FRACTION * peakPowerW) / fullLoadTorqueNm;
  const batteryCapNm = (peakPowerW * socFactor) / Math.max(omegaRadS, minOmegaRadS);
  return Math.min(ceilingNm, batteryCapNm);
}
