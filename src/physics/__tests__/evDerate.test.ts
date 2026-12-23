import { describe, expect, it } from 'vitest';
import { BUILT_IN_PRESETS } from '../../presets';
import type { SimState, ThermalState, VehiclePreset } from '../../types/powertrain';
import { batteryPowerFactor, motorTorqueFactor, peakCurvePowerW } from '../evDerate';
import { computeEvDriveTelemetry } from '../evDrive';
import { computePowertrainStep } from '../solver';
import { createInitialThermalState, stepThermalState } from '../thermal';

const ev150 = BUILT_IN_PRESETS.find((p) => p.id === 'ev-150kw')!;
const evTrack = BUILT_IN_PRESETS.find((p) => p.id === 'ev-300kw-track')!;
const iceNa = BUILT_IN_PRESETS.find((p) => p.id === 'ice-2l-na')!;
const WOT = { throttle: 1, gearIndex: 0, roadGradeRad: 0 };
const V_100_MS = 100 / 3.6;
const DT = 0.02;

function stateAt(speedMs: number, limits: Partial<ThermalState>, throttle = 1, preset = ev150): SimState {
  const thermal = { ...createInitialThermalState('EV'), ...limits };
  return computePowertrainStep(preset, { ...WOT, throttle }, speedMs, 0, 0, undefined, thermal);
}

function stepThermal(preset: VehiclePreset, s: SimState, thermal: ThermalState): ThermalState {
  const ev = computeEvDriveTelemetry(preset, s.engineRpm, s.engineTorqueNm, thermal.batterySoc);
  const capKwh = preset.evElectrics!.batteryCapacityKwh;
  return stepThermalState(thermal, ev.heatRejectionW, ev.electricalPowerW, capKwh, s.speedMs, DT, 'EV');
}

/** 0-100 km/h time; with `start`, charge and temperature are stepped and fed back as in the app. */
function zeroTo100Sec(preset: VehiclePreset, start?: ThermalState): number {
  let state: SimState | undefined;
  let thermal = start;
  for (let i = 1; i <= 3000; i += 1) {
    state = computePowertrainStep(
      preset, WOT, state?.speedMs ?? 0, DT, state?.accelerationMs2 ?? 0, state, thermal,
    );
    if (thermal) thermal = stepThermal(preset, state, thermal);
    if (state.speedMs >= V_100_MS) return i * DT;
  }
  return Infinity;
}

describe('EV power limits at low charge and high motor temperature', () => {
  it('tapers linearly between the thresholds and clamps outside them', () => {
    expect([1, 0.2, 0.125, 0.05, 0].map(batteryPowerFactor)).toEqual([1, 1, expect.closeTo(0.5, 9), 0, 0]);
    expect([22, 110, 127.5, 145, 200].map(motorTorqueFactor)).toEqual([1, 1, expect.closeTo(0.5, 9), 0, 0]);
  });

  it('finds the curve peak between torque points, so a barely-low battery causes no power step', () => {
    expect(peakCurvePowerW(ev150.torqueCurve)).toBeGreaterThan(stateAt(20, {}).enginePowerW);
    for (let v = 1; v <= 45; v += 0.25) {
      const full = stateAt(v, {}).enginePowerW;
      expect(stateAt(v, { batterySoc: 0.19999 }).enginePowerW / full).toBeGreaterThan(0.999);
    }
  });

  it('reduces full-throttle power progressively as charge falls, reaching zero at 5%', () => {
    const powers = [0.85, 0.15, 0.125, 0.1, 0.075, 0.05].map((batterySoc) => stateAt(25, { batterySoc }).enginePowerW);
    for (let i = 1; i < powers.length; i += 1) expect(powers[i]).toBeLessThan(powers[i - 1]);
    expect(powers[2]).toBeCloseTo(0.5 * peakCurvePowerW(ev150.torqueCurve), 3);
    expect(powers[5]).toBe(0);
    expect(stateAt(0, { batterySoc: 0.05 }).engineTorqueNm).toBe(0);
  });

  it('reduces full-throttle power progressively as the motor heats, reaching zero at 145 C', () => {
    const powers = [110, 120, 127.5, 135, 145].map((coreTempC) => stateAt(25, { coreTempC }).enginePowerW);
    for (let i = 1; i < powers.length; i += 1) expect(powers[i]).toBeLessThan(powers[i - 1]);
    expect(powers[2]).toBeCloseTo(0.5 * powers[0], 3);
    expect(powers[4]).toBe(0);
  });

  it('leaves part throttle, regen braking and ICE untouched', () => {
    expect(stateAt(25, { batterySoc: 0.15, coreTempC: 120 }, 0.3)).toEqual(stateAt(25, {}, 0.3));
    expect(stateAt(25, { batterySoc: 0.05, coreTempC: 145 }, 0)).toEqual(stateAt(25, {}, 0));
    expect(stateAt(25, { batterySoc: 0.05, coreTempC: 145 }, 1, iceNa)).toEqual(stateAt(25, {}, 1, iceNa));
  });

  it('keeps normal 0-100 km/h times unchanged and slows them when limited', () => {
    for (const [preset, baselineSec] of [[ev150, 7.28], [evTrack, 4.1]] as const) {
      const normal = createInitialThermalState('EV');
      // Baselines were recorded on the solver before the limits existed.
      expect(zeroTo100Sec(preset)).toBeCloseTo(baselineSec, 6);
      expect(zeroTo100Sec(preset, normal)).toBeCloseTo(baselineSec, 6);
      expect(zeroTo100Sec(preset, { ...normal, batterySoc: 0.1 })).toBeGreaterThan(baselineSec * 1.2);
      expect(zeroTo100Sec(preset, { ...normal, coreTempC: 130 })).toBeGreaterThan(baselineSec * 1.2);
    }
  });

  it('runs out of power instead of holding full power on a sustained climb with a depleting battery', () => {
    const climb = { ...WOT, roadGradeRad: (10 * Math.PI) / 180 };
    let thermal: ThermalState = { ...createInitialThermalState('EV'), batterySoc: 0.2 };
    let state = computePowertrainStep(evTrack, climb, 30, 0, 0, undefined, thermal);
    const startPowerW = state.enginePowerW;
    for (let i = 0; i < (20 * 60) / DT; i += 1) {
      state = computePowertrainStep(evTrack, climb, state.speedMs, DT, state.accelerationMs2, state, thermal);
      thermal = stepThermal(evTrack, state, thermal);
    }
    expect(startPowerW).toBeGreaterThan(200_000);
    expect(thermal.batterySoc).toBeLessThan(0.08);
    expect(state.enginePowerW).toBeLessThan(startPowerW * 0.15);
  });

  it('keeps full launch torque on a low battery, then fades it out before the battery is empty', () => {
    const launchNm = (batterySoc: number) => stateAt(0, { batterySoc }).engineTorqueNm;
    expect(launchNm(0.1)).toBeCloseTo(launchNm(0.85), 6);
    expect(launchNm(0.0525)).toBeGreaterThan(0);
    expect(launchNm(0.0525)).toBeLessThan(launchNm(0.85) * 0.5);
    expect(launchNm(0.05)).toBe(0);
  });

  it.each([1 / 60, 0.05])('fades torque smoothly as an empty car creeps to a stop (dt %f s)', (dt) => {
    const climb = { ...WOT, roadGradeRad: (10 * Math.PI) / 180 };
    let state = computePowertrainStep(ev150, climb, 3, 0, 0);
    let largestStepNm = 0;
    for (let i = 0; i <= 120 / dt; i += 1) {
      const batterySoc = 0.05 + 0.003 * Math.max(0, 1 - (i * dt) / 100);
      const limits = { ...createInitialThermalState('EV'), batterySoc };
      const next = computePowertrainStep(ev150, climb, state.speedMs, dt, state.accelerationMs2, state, limits);
      if (i > 0) largestStepNm = Math.max(largestStepNm, Math.abs(next.engineTorqueNm - state.engineTorqueNm));
      state = next;
    }
    expect(state.speedMs).toBe(0);
    expect(state.engineTorqueNm).toBe(0);
    expect(largestStepNm).toBeLessThan(15);
  });
});
