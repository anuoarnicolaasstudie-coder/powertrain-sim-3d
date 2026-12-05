import { describe, expect, it } from 'vitest';
import {
  AIR_DENSITY_KGM3,
  GRAVITY_MS2,
  computePowertrainStep,
  radPerSecToRpm,
  rpmToRadPerSec,
} from '../solver';
import { computeEquivalentMassKg } from '../inertia';
import { sampleTorqueNm } from '../torqueCurves';
import { BUILT_IN_PRESETS } from '../../presets';

const icePreset = BUILT_IN_PRESETS.find((p) => p.id === 'ice-2l-na')!;
const evPreset = BUILT_IN_PRESETS.find((p) => p.id === 'ev-150kw')!;

function expectRelClose(actual: number, expected: number, relTol = 1e-3): void {
  const scale = Math.max(1, Math.abs(expected));
  expect(Math.abs(actual - expected) / scale).toBeLessThanOrEqual(relTol);
}

describe('angular conversion & torque curves', () => {
  it('converts RPM <-> rad/s deterministically', () => {
    const omega = rpmToRadPerSec(3000);
    expectRelClose(omega, 100 * Math.PI, 1e-9);
    expectRelClose(radPerSecToRpm(omega), 3000, 1e-9);
  });

  it('interpolates piecewise linear torque scaled by throttle', () => {
    expectRelClose(sampleTorqueNm(4000, icePreset.torqueCurve, 1.0), 197, 1e-6);
    expectRelClose(sampleTorqueNm(4000, icePreset.torqueCurve, 0.5), 98.5, 1e-6);
  });
});

describe('computePowertrainStep golden benchmarks', () => {
  it('matches hand-calculated SI state (with m_eq) for ICE Gear 3 at 20 m/s', () => {
    const v = 20;
    const state = computePowertrainStep(
      icePreset,
      { throttle: 1.0, gearIndex: 2, roadGradeRad: 0 },
      v,
      0,
    );

    const iTot = 1.54 * 4.1;
    const omegaW = v / 0.315;
    const omegaE = omegaW * iTot;
    const rpm = (omegaE * 60) / (2 * Math.PI);
    const tE = 192 + ((rpm - 3500) / 1000) * (202 - 192);
    const pE = tE * omegaE;
    const tW = tE * iTot * 0.88;
    const fT = tW / 0.315;
    const fRoll = 0.012 * 1400 * GRAVITY_MS2;
    const fDrag = 0.5 * AIR_DENSITY_KGM3 * 0.3 * 2.25 * v * v;
    const fNet = fT - (fRoll + fDrag);
    const mEq = computeEquivalentMassKg(1400, 0.315, iTot, 0.88, 3.2, 0.18);
    const accel = fNet / mEq;

    expect(state.clutchSlipping).toBe(false);
    expect(state.revLimited).toBe(false);
    expect(state.tractionLimited).toBe(false);
    expectRelClose(state.equivalentMassKg, mEq, 1e-6);
    expectRelClose(state.engineRpm, rpm, 1e-6);
    expectRelClose(state.engineOmegaRadS, omegaE, 1e-6);
    expectRelClose(state.engineTorqueNm, tE, 1e-6);
    expectRelClose(state.enginePowerW, pE, 1e-6);
    expectRelClose(state.wheelTorqueNm, tW, 1e-6);
    expectRelClose(state.forces.tractiveForceN, fT, 1e-6);
    expectRelClose(state.forces.rollingResistanceN, fRoll, 1e-6);
    expectRelClose(state.forces.aeroDragN, fDrag, 1e-6);
    expect(state.forces.gradeForceN).toBe(0);
    expectRelClose(state.accelerationMs2, accel, 1e-6);
  });

  it('matches hand-calculated SI state for EV at 10 m/s and high RPM taper', () => {
    const stateLow = computePowertrainStep(
      evPreset,
      { throttle: 1.0, gearIndex: 0, roadGradeRad: 0 },
      10,
      0,
    );

    const fT = (310 * 9.0 * 0.94) / 0.33;
    const fRoll = 0.01 * 1750 * GRAVITY_MS2;
    const fDrag = 0.5 * AIR_DENSITY_KGM3 * 0.24 * 2.35 * 100;
    const mEq = computeEquivalentMassKg(1750, 0.33, 9.0, 0.94, 3.2, 0.06);
    const accel = (fT - (fRoll + fDrag)) / mEq;

    expect(stateLow.clutchSlipping).toBe(false);
    expectRelClose(stateLow.engineTorqueNm, 310, 1e-6);
    expectRelClose(stateLow.forces.tractiveForceN, fT, 1e-6);
    expectRelClose(stateLow.accelerationMs2, accel, 1e-6);

    const stateHigh = computePowertrainStep(
      evPreset,
      { throttle: 1.0, gearIndex: 0, roadGradeRad: 0 },
      35,
      0,
    );
    expect(stateHigh.engineRpm).toBeGreaterThan(8000);
    expect(stateHigh.engineTorqueNm).toBeLessThan(180);
    expect(stateHigh.enginePowerW).toBeGreaterThan(140_000);
  });

  it('handles zero-speed launch for ICE (clutch-slip idle) and EV (0 RPM peak torque)', () => {
    const iceLaunch = computePowertrainStep(
      icePreset,
      { throttle: 1.0, gearIndex: 0, roadGradeRad: 0 },
      0,
      0,
    );
    expect(iceLaunch.clutchSlipping).toBe(true);
    expect(iceLaunch.engineRpm).toBe(icePreset.idleRpm);
    expectRelClose(iceLaunch.engineTorqueNm, 120, 1e-6);
    expect(iceLaunch.forces.tractiveForceN).toBeGreaterThan(0);
    expect(iceLaunch.accelerationMs2).toBeGreaterThan(0);

    const evLaunch = computePowertrainStep(
      evPreset,
      { throttle: 1.0, gearIndex: 0, roadGradeRad: 0 },
      0,
      0,
    );
    expect(evLaunch.clutchSlipping).toBe(false);
    expect(evLaunch.engineRpm).toBe(0);
    expectRelClose(evLaunch.engineTorqueNm, 310, 1e-6);
    expect(evLaunch.accelerationMs2).toBeGreaterThan(3.5);
  });

  it('computes uphill grade resistance and cosine rolling resistance accurately', () => {
    const alpha = (10 * Math.PI) / 180;
    const state = computePowertrainStep(
      icePreset,
      { throttle: 0.5, gearIndex: 1, roadGradeRad: alpha },
      15,
      0,
    );
    expectRelClose(state.forces.rollingResistanceN, 0.012 * 1400 * GRAVITY_MS2 * Math.cos(alpha), 1e-6);
    expectRelClose(state.forces.gradeForceN, 1400 * GRAVITY_MS2 * Math.sin(alpha), 1e-6);
  });

  it('engages redline rev-limiter and clamps huge dt spikes', () => {
    const revCut = computePowertrainStep(
      icePreset,
      { throttle: 1.0, gearIndex: 0, roadGradeRad: 0 },
      60,
      5.0,
    );
    expect(revCut.revLimited).toBe(true);
    expect(revCut.engineTorqueNm).toBe(0);
    expect(revCut.forces.tractiveForceN).toBe(0);
    expect(revCut.speedMs).toBeGreaterThan(59);
    expect(revCut.speedMs).toBeLessThan(60);
  });

  it('holds parked flat vehicle in static equilibrium (v=0, throttle=0 => a=0)', () => {
    const parked = computePowertrainStep(
      icePreset,
      { throttle: 0, gearIndex: 0, roadGradeRad: 0 },
      0,
      0.02,
    );
    expect(parked.forces.tractiveForceN).toBe(0);
    expect(parked.forces.rollingResistanceN).toBe(0);
    expect(parked.forces.netForceN).toBe(0);
    expect(parked.accelerationMs2).toBe(0);
    expect(parked.speedMs).toBe(0);
  });

  it('distinguishes mild hill static hold from steep hill rollback tendency at v=0', () => {
    const mildHill = computePowertrainStep(
      icePreset,
      { throttle: 0, gearIndex: 0, roadGradeRad: (0.5 * Math.PI) / 180 },
      0,
      0.02,
    );
    expect(mildHill.forces.netForceN).toBeCloseTo(0, 6);
    expect(mildHill.accelerationMs2).toBeCloseTo(0, 6);

    const steepHill = computePowertrainStep(
      icePreset,
      { throttle: 0, gearIndex: 0, roadGradeRad: (10 * Math.PI) / 180 },
      0,
      0.02,
    );
    expect(steepHill.forces.netForceN).toBeLessThan(0);
    expect(steepHill.accelerationMs2).toBeLessThan(0);
    expect(steepHill.speedMs).toBe(0);
  });

  it('conserves mechanical power across driveline when clutch is locked', () => {
    const v = 22;
    const state = computePowertrainStep(
      icePreset,
      { throttle: 0.85, gearIndex: 2, roadGradeRad: 0 },
      v,
      0,
    );
    expect(state.clutchSlipping).toBe(false);
    expectRelClose(state.wheelTorqueNm * state.wheelOmegaRadS, state.enginePowerW * icePreset.drivelineEfficiency, 1e-6);
    expectRelClose(state.forces.tractiveForceN * v, state.enginePowerW * icePreset.drivelineEfficiency, 1e-6);
  });
});
