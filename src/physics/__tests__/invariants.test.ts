import { describe, expect, it } from 'vitest';
import {
  AIR_DENSITY_KGM3,
  GRAVITY_MS2,
  computePowertrainStep,
} from '../solver';
import { computeEquivalentMassKg } from '../inertia';
import { computeMaxTractiveForceN } from '../traction';
import { BUILT_IN_PRESETS } from '../../presets';

const icePreset = BUILT_IN_PRESETS.find((p) => p.id === 'ice-2l-na')!;
const evPreset = BUILT_IN_PRESETS.find((p) => p.id === 'ev-150kw')!;

function expectRelClose(actual: number, expected: number, relTol = 1e-4): void {
  const scale = Math.max(1, Math.abs(expected));
  expect(Math.abs(actual - expected) / scale).toBeLessThanOrEqual(relTol);
}

describe('textbook longitudinal invariants', () => {
  it('verifies hand-derived m_eq and weight-transfer F_t_max to < 1e-4', () => {
    // ICE Gear 1: i_tot = 3.62 * 4.10 = 14.842
    const mEq = computeEquivalentMassKg(1400, 0.315, 14.842, 0.88, 3.2, 0.18);
    const expectedMeq =
      1400 + 3.2 / (0.315 * 0.315) + (0.18 * 14.842 * 14.842 * 0.88) / (0.315 * 0.315);
    expectRelClose(mEq, expectedMeq, 1e-6);

    // RWD dynamic load transfer at a_prev = 3.0 m/s^2 on 5 deg grade
    const alpha = (5 * Math.PI) / 180;
    const fzStaticRear = 0.48 * 1400 * GRAVITY_MS2 * Math.cos(alpha);
    const deltaFz = (1400 * 3.0 * 0.52) / 2.65;
    const expectedFtMaxRwd = 0.95 * (fzStaticRear + deltaFz);
    const actualRwd = computeMaxTractiveForceN({
      massKg: 1400,
      gravityMs2: GRAVITY_MS2,
      gradeRad: alpha,
      drivetrainLayout: 'RWD',
      wheelbaseM: 2.65,
      cgHeightM: 0.52,
      frontWeightFraction: 0.52,
      tireFrictionCoeff: 0.95,
      prevAccelMs2: 3.0,
    });
    expectRelClose(actualRwd, expectedFtMaxRwd, 1e-6);

    // FWD loses normal load under acceleration
    const actualFwd = computeMaxTractiveForceN({
      massKg: 1400,
      gravityMs2: GRAVITY_MS2,
      gradeRad: alpha,
      drivetrainLayout: 'FWD',
      wheelbaseM: 2.65,
      cgHeightM: 0.52,
      frontWeightFraction: 0.52,
      tireFrictionCoeff: 0.95,
      prevAccelMs2: 3.0,
    });
    expectRelClose(actualFwd, 0.95 * (0.52 * 1400 * GRAVITY_MS2 * Math.cos(alpha) - deltaFz), 1e-6);

    // AWD uses 100% of total normal load (net weight transfer = 0)
    const actualAwd = computeMaxTractiveForceN({
      massKg: 1400,
      gravityMs2: GRAVITY_MS2,
      gradeRad: alpha,
      drivetrainLayout: 'AWD',
      wheelbaseM: 2.65,
      cgHeightM: 0.52,
      frontWeightFraction: 0.52,
      tireFrictionCoeff: 0.95,
      prevAccelMs2: 3.0,
    });
    expectRelClose(actualAwd, 0.95 * 1400 * GRAVITY_MS2 * Math.cos(alpha), 1e-6);
  });

  it('conserves mechanical work & energy within < 0.5% over 5s RK4 acceleration', () => {
    const dt = 0.05;
    const steps = 100; // 5.0 seconds
    const gradeRad = (3 * Math.PI) / 180;
    const inputs = { throttle: 1.0, gearIndex: 2, roadGradeRad: gradeRad };

    let v = 14.0; // locked clutch in Gear 3
    let prev = computePowertrainStep(icePreset, inputs, v, 0);
    const mEq = prev.equivalentMassKg;
    const vStart = v;

    let workTractive = 0;
    let workLosses = 0;
    let distM = 0;

    for (let i = 0; i < steps; i += 1) {
      const next = computePowertrainStep(icePreset, inputs, v, dt, prev.accelerationMs2);
      const vMid = 0.5 * (prev.speedMs + next.speedMs);
      distM += vMid * dt;
      workTractive += 0.5 * (prev.forces.tractiveForceN * prev.speedMs + next.forces.tractiveForceN * next.speedMs) * dt;
      workLosses +=
        0.5 *
        ((prev.forces.rollingResistanceN + prev.forces.aeroDragN) * prev.speedMs +
          (next.forces.rollingResistanceN + next.forces.aeroDragN) * next.speedMs) *
        dt;
      v = next.speedMs;
      prev = next;
    }

    const deltaKE = 0.5 * mEq * (v * v - vStart * vStart);
    const deltaPE = icePreset.massKg * GRAVITY_MS2 * distM * Math.sin(gradeRad);
    const rhs = deltaKE + deltaPE + workLosses;
    const relErr = Math.abs(workTractive - rhs) / Math.max(1, Math.abs(workTractive));
    expect(relErr).toBeLessThan(0.005);
  });

  it('clamps tractive force accurately on low-mu wet/snow surface (mu = 0.25)', () => {
    const state = computePowertrainStep(
      evPreset,
      { throttle: 1.0, gearIndex: 0, roadGradeRad: 0, overrides: { tireFrictionCoeff: 0.25 } },
      5,
      0,
      0,
    );
    const expectedMax = 0.25 * 0.5 * 1750 * GRAVITY_MS2;
    expect(state.tractionLimited).toBe(true);
    expectRelClose(state.maxTractiveForceN, expectedMax, 1e-4);
    expectRelClose(state.forces.tractiveForceN, expectedMax, 1e-4);
    expect(state.accelerationMs2).toBeLessThan(1.3);
  });

  it('applies closed-throttle engine/regen braking smoothly to standstill without reversing', () => {
    const braking = computePowertrainStep(
      evPreset,
      { throttle: 0, gearIndex: 0, roadGradeRad: 0 },
      20,
      0,
    );
    expect(braking.engineBrakingTorqueNm).toBeGreaterThan(100);
    expect(braking.forces.tractiveForceN).toBeLessThan(-1000);
    expect(braking.accelerationMs2).toBeLessThan(-1.5);

    // Integrate down to standstill
    let v = 5;
    let aPrev = 0;
    for (let i = 0; i < 160; i += 1) {
      const s = computePowertrainStep(evPreset, { throttle: 0, gearIndex: 0, roadGradeRad: 0 }, v, 0.05, aPrev);
      v = s.speedMs;
      aPrev = s.accelerationMs2;
    }
    const stopped = computePowertrainStep(evPreset, { throttle: 0, gearIndex: 0, roadGradeRad: 0 }, v, 0.05, aPrev);
    expect(stopped.speedMs).toBe(0);
    expect(stopped.accelerationMs2).toBe(0);
  });

  it('reaches terminal velocity equilibrium and realistic 0-100 km/h times', () => {
    // Terminal velocity in Gear 6 (ICE)
    let lo = 20;
    let hi = 66;
    for (let i = 0; i < 40; i += 1) {
      const mid = (lo + hi) * 0.5;
      const s = computePowertrainStep(icePreset, { throttle: 1.0, gearIndex: 5, roadGradeRad: 0 }, mid, 0);
      if (s.forces.netForceN > 0) lo = mid;
      else hi = mid;
    }
    const vTerm = (lo + hi) * 0.5;
    const eq = computePowertrainStep(icePreset, { throttle: 1.0, gearIndex: 5, roadGradeRad: 0 }, vTerm, 0.02);
    expect(Math.abs(eq.accelerationMs2)).toBeLessThan(1e-3);
    expect(eq.forces.aeroDragN).toBeCloseTo(0.5 * AIR_DENSITY_KGM3 * 0.3 * 2.25 * vTerm * vTerm, 0);

    // 0-100 km/h (27.78 m/s) ICE with redline upshifts
    const targetMs = 100 / 3.6;
    let vIce = 0;
    let aIce = 0;
    let gear = 0;
    let tIce = 0;
    while (vIce < targetMs && tIce < 20) {
      const s = computePowertrainStep(icePreset, { throttle: 1.0, gearIndex: gear, roadGradeRad: 0 }, vIce, 0.02, aIce);
      if (s.engineRpm >= icePreset.redlineRpm * 0.98 && gear < icePreset.gearRatios.length - 1) {
        gear += 1;
      }
      vIce = s.speedMs;
      aIce = s.accelerationMs2;
      tIce += 0.02;
    }
    expect(tIce).toBeGreaterThan(7.5);
    expect(tIce).toBeLessThan(11.5);

    // 0-100 km/h EV
    let vEv = 0;
    let aEv = 0;
    let tEv = 0;
    while (vEv < targetMs && tEv < 20) {
      const s = computePowertrainStep(evPreset, { throttle: 1.0, gearIndex: 0, roadGradeRad: 0 }, vEv, 0.02, aEv);
      vEv = s.speedMs;
      aEv = s.accelerationMs2;
      tEv += 0.02;
    }
    expect(tEv).toBeGreaterThan(5.5);
    expect(tEv).toBeLessThan(8.5);
  });
});
