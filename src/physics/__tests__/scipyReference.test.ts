import { describe, expect, it } from 'vitest';
import icePresetJson from '../../presets/ice-2l-na.json';
import iceTurboPresetJson from '../../presets/ice-2l-turbo.json';
import type { SimState, VehiclePreset } from '../../types/powertrain';
import { computePowertrainStep, rpmToRadPerSec } from '../solver';

const icePreset = icePresetJson as VehiclePreset;
const iceTurboPreset = iceTurboPresetJson as VehiclePreset;

/**
 * Values printed by `python matlab/verify_powertrain_scipy.py` (DOP853, rtol 1e-8).
 * Re-run the script and update these if a preset or a physics constant changes.
 */
const SCIPY = {
  brakeSpeedMs4s: 12.090695,
  brakeDiscTempC4s: 369.1,
  turbo: [
    { timeSec: 0.5, rpm: 109484.77, boostPa: 63766.95 },
    { timeSec: 2.0, rpm: 153435.98, boostPa: 136889.43, chargeTempC: 52.896 },
  ],
};

const DT_SEC = 0.02;

/** Speeds, turbo rpm and boost: RK4 at 0.02 s agrees far inside this 0.01% band. */
const REL_TOL = 1e-4;
/**
 * Disc temperature uses a first-order step, so it carries a time-step error of about
 * 0.04 C at 0.02 s, shrinking in proportion to dt. 0.25 C is under 0.1% of the 344 C rise.
 */
const DISC_TEMP_TOL_C = 0.25;
/** Charge-air temperature is algebraic in boost; the reference is printed to 0.001 C. */
const CHARGE_TEMP_TOL_C = 0.01;

function expectRelWithin(actual: number, expected: number, relTol: number): void {
  expect(Math.abs(actual - expected) / Math.abs(expected)).toBeLessThan(relTol);
}

function expectAbsWithin(actual: number, expected: number, tol: number): void {
  expect(Math.abs(actual - expected)).toBeLessThan(tol);
}

describe('SciPy DOP853 cross-verified braking', () => {
  it('matches speed and disc temperature after 4 s of full braking from 50 m/s in gear 4', () => {
    const inputs = { throttle: 0, gearIndex: 3, roadGradeRad: 0, brakePedal: 1 };
    let state: SimState | undefined;
    for (let i = 0; i < Math.round(4 / DT_SEC); i += 1) {
      state = computePowertrainStep(
        icePreset,
        inputs,
        state?.speedMs ?? 50,
        DT_SEC,
        state?.accelerationMs2 ?? 0,
        state,
      );
    }

    expectRelWithin(state!.speedMs, SCIPY.brakeSpeedMs4s, REL_TOL);
    expectAbsWithin(state!.brakes.discTempC, SCIPY.brakeDiscTempC4s, DISC_TEMP_TOL_C);
  });
});

describe('SciPy DOP853 cross-verified turbo spool', () => {
  it.each(SCIPY.turbo)('matches the full-throttle spool at 4500 engine rpm after $timeSec s', (ref) => {
    // The reference holds engine speed constant, so hold the road speed that gives 4500 rpm in gear 3.
    const gearIndex = 2;
    const totalRatio = iceTurboPreset.gearRatios[gearIndex] * iceTurboPreset.finalDriveRatio;
    const heldSpeedMs = (rpmToRadPerSec(4500) * iceTurboPreset.wheelRadiusM) / totalRatio;

    let state: SimState | undefined;
    for (let i = 0; i < Math.round(ref.timeSec / DT_SEC); i += 1) {
      state = computePowertrainStep(
        iceTurboPreset,
        { throttle: 1, gearIndex, roadGradeRad: 0 },
        heldSpeedMs,
        DT_SEC,
        0,
        state,
      );
    }

    expectRelWithin(state!.turbo.turboRpm, ref.rpm, REL_TOL);
    expectRelWithin(state!.turbo.boostPressurePa, ref.boostPa, REL_TOL);
    if (ref.chargeTempC !== undefined) {
      expectAbsWithin(state!.turbo.chargeAirTempC, ref.chargeTempC, CHARGE_TEMP_TOL_C);
    }
  });
});
