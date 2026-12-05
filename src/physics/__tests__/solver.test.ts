import { describe, expect, it } from 'vitest';
import {
  AIR_DENSITY_KGM3,
  GRAVITY_MS2,
  computePowertrainStep,
  radPerSecToRpm,
  rpmToRadPerSec,
} from '../solver';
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
    const fullMid = sampleTorqueNm(4000, icePreset.torqueCurve, 1.0);
    expectRelClose(fullMid, 197, 1e-6);
    const halfMid = sampleTorqueNm(4000, icePreset.torqueCurve, 0.5);
    expectRelClose(halfMid, 98.5, 1e-6);
  });
});

describe('computePowertrainStep golden benchmarks', () => {
  it('matches hand-calculated SI state for ICE Gear 3 at 20 m/s', () => {
    const dt = 0.02;
    const v = 20;
    const state = computePowertrainStep(
      icePreset,
      { throttle: 1.0, gearIndex: 2, roadGradeRad: 0 },
      v,
      dt,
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
    const accel = fNet / 1400;

    expect(state.clutchSlipping).toBe(false);
    expect(state.revLimited).toBe(false);
    expectRelClose(state.engineRpm, rpm);
    expectRelClose(state.engineOmegaRadS, omegaE);
    expectRelClose(state.engineTorqueNm, tE);
    expectRelClose(state.enginePowerW, pE);
    expectRelClose(state.wheelTorqueNm, tW);
    expectRelClose(state.forces.tractiveForceN, fT);
    expectRelClose(state.forces.rollingResistanceN, fRoll);
    expectRelClose(state.forces.aeroDragN, fDrag);
    expect(state.forces.gradeForceN).toBe(0);
    expectRelClose(state.accelerationMs2, accel);
    expectRelClose(state.speedMs, v + accel * dt);
  });

  it('matches hand-calculated SI state for EV at 10 m/s (constant torque) and high RPM taper', () => {
    const stateLow = computePowertrainStep(
      evPreset,
      { throttle: 1.0, gearIndex: 0, roadGradeRad: 0 },
      10,
      0.02,
    );

    const fT = (310 * 9.0 * 0.94) / 0.33;
    const fRoll = 0.01 * 1750 * GRAVITY_MS2;
    const fDrag = 0.5 * AIR_DENSITY_KGM3 * 0.24 * 2.35 * 100;
    const accel = (fT - (fRoll + fDrag)) / 1750;

    expect(stateLow.clutchSlipping).toBe(false);
    expectRelClose(stateLow.engineTorqueNm, 310);
    expectRelClose(stateLow.forces.tractiveForceN, fT);
    expectRelClose(stateLow.accelerationMs2, accel);

    // High speed ~36.65 m/s -> ~9545 RPM in field-weakening region
    const stateHigh = computePowertrainStep(
      evPreset,
      { throttle: 1.0, gearIndex: 0, roadGradeRad: 0 },
      35,
      0.02,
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
      0.02,
    );
    expect(iceLaunch.clutchSlipping).toBe(true);
    expect(iceLaunch.engineRpm).toBe(icePreset.idleRpm);
    expectRelClose(iceLaunch.engineTorqueNm, 120);
    expect(iceLaunch.forces.tractiveForceN).toBeGreaterThan(0);
    expect(iceLaunch.accelerationMs2).toBeGreaterThan(0);

    const evLaunch = computePowertrainStep(
      evPreset,
      { throttle: 1.0, gearIndex: 0, roadGradeRad: 0 },
      0,
      0.02,
    );
    expect(evLaunch.clutchSlipping).toBe(false);
    expect(evLaunch.engineRpm).toBe(0);
    expectRelClose(evLaunch.engineTorqueNm, 310);
    expect(evLaunch.accelerationMs2).toBeGreaterThan(4);
  });

  it('computes uphill grade resistance and cosine rolling resistance accurately', () => {
    const alpha = (10 * Math.PI) / 180;
    const state = computePowertrainStep(
      icePreset,
      { throttle: 0.5, gearIndex: 1, roadGradeRad: alpha },
      15,
      0.02,
    );
    const expectedRoll = 0.012 * 1400 * GRAVITY_MS2 * Math.cos(alpha);
    const expectedGrade = 1400 * GRAVITY_MS2 * Math.sin(alpha);
    expectRelClose(state.forces.rollingResistanceN, expectedRoll);
    expectRelClose(state.forces.gradeForceN, expectedGrade);
  });

  it('engages redline rev-limiter and clamps huge dt spikes', () => {
    // At 60 m/s in Gear 1 (i_tot = 14.842), RPM >> 6800
    const revCut = computePowertrainStep(
      icePreset,
      { throttle: 1.0, gearIndex: 0, roadGradeRad: 0 },
      60,
      5.0,
    );
    expect(revCut.revLimited).toBe(true);
    expect(revCut.engineTorqueNm).toBe(0);
    expect(revCut.forces.tractiveForceN).toBe(0);
    // Speed change bounded by MAX_DT_SEC = 0.05 (must not explode)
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
    // 0.5 deg uphill: sin(0.5 deg) ≈ 0.00873 < C_rr (0.012) -> held stationary
    const mildHill = computePowertrainStep(
      icePreset,
      { throttle: 0, gearIndex: 0, roadGradeRad: (0.5 * Math.PI) / 180 },
      0,
      0.02,
    );
    expect(mildHill.forces.netForceN).toBeCloseTo(0, 6);
    expect(mildHill.accelerationMs2).toBeCloseTo(0, 6);

    // 10 deg uphill: gravity overcomes static rolling resistance -> negative accel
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
    const wheelPowerFromTorque = state.wheelTorqueNm * state.wheelOmegaRadS;
    const wheelPowerFromForce = state.forces.tractiveForceN * v;
    const expectedWheelPower = state.enginePowerW * icePreset.drivelineEfficiency;
    expectRelClose(wheelPowerFromTorque, expectedWheelPower, 1e-6);
    expectRelClose(wheelPowerFromForce, expectedWheelPower, 1e-6);
  });

  it('reaches zero acceleration at steady-state terminal velocity equilibrium', () => {
    // Find exact drag-limited speed where F_t(v) == F_roll + F_drag in Gear 6 (overdrive 0.82)
    let lo = 20;
    let hi = 66;
    for (let i = 0; i < 40; i += 1) {
      const mid = (lo + hi) * 0.5;
      const s = computePowertrainStep(
        icePreset,
        { throttle: 1.0, gearIndex: 5, roadGradeRad: 0 },
        mid,
        0,
      );
      if (s.forces.netForceN > 0) lo = mid;
      else hi = mid;
    }
    const vTerm = (lo + hi) * 0.5;
    const eq = computePowertrainStep(
      icePreset,
      { throttle: 1.0, gearIndex: 5, roadGradeRad: 0 },
      vTerm,
      0.02,
    );
    expect(eq.revLimited).toBe(false);
    expect(Math.abs(eq.forces.netForceN)).toBeLessThan(1.0);
    expect(Math.abs(eq.accelerationMs2)).toBeLessThan(1e-3);
    expectRelClose(eq.speedMs, vTerm, 1e-4);
  });
});
