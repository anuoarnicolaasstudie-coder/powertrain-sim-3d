import { describe, expect, it } from 'vitest';
import icePresetJson from '../../presets/ice-2l-na.json';
import iceTurboPresetJson from '../../presets/ice-2l-turbo.json';
import evPresetJson from '../../presets/ev-150kw.json';
import evTrackPresetJson from '../../presets/ev-300kw-track.json';
import { computePowertrainStep, rpmToRadPerSec } from '../solver';
import {
  ATM_PRESSURE_PA,
  computeIceCycleTelemetry,
  computeSliderCrank,
  resolveIceGeometry,
  sampleIceCycleTraces,
} from '../iceCycle';
import { computeEvDriveTelemetry } from '../evDrive';
import { createInitialThermalState, stepThermalState } from '../thermal';
import type { VehiclePreset } from '../../types/powertrain';

const icePreset = icePresetJson as VehiclePreset;
const iceTurboPreset = iceTurboPresetJson as VehiclePreset;
const evPreset = evPresetJson as VehiclePreset;
const evTrackPreset = evTrackPresetJson as VehiclePreset;

describe('ICE cycle thermodynamics & slider-crank dynamics', () => {
  it('matches SciPy reference BMEP, displacement, and 4-cyl shaking forces at 4500 RPM', () => {
    const t = computeIceCycleTelemetry(icePreset, 4500, 202, 1.0);
    expect(t.displacementM3).toBeCloseTo(0.001998229, 7);
    expect(t.bmepPa).toBeCloseTo(1270328.4, 0);
    expect(t.primaryShakePeakN).toBe(0);
    expect(t.secondaryShakePeakN).toBeCloseTo(6159.0033, 1);
    expect(t.imepPa).toBeGreaterThan(t.bmepPa);
    expect(t.mechanicalEfficiency).toBeGreaterThan(0.75);
    expect(t.mechanicalEfficiency).toBeLessThan(0.95);
  });

  it('cancels 1st-order I4 shaking force identically across all crank angles', () => {
    const g = resolveIceGeometry(icePreset);
    const omega = rpmToRadPerSec(5200);
    const r = g.strokeM * 0.5;
    const phases = [0, Math.PI, Math.PI, 0];
    let maxPrimarySum = 0;

    for (let deg = 0; deg < 720; deg += 5) {
      const th = (deg * Math.PI) / 180;
      const sumF1 = phases.reduce(
        (acc, p) => acc + computeSliderCrank(th + p, r, g.conRodLengthM, omega, g.reciprocatingMassKg).primaryForceN,
        0,
      );
      maxPrimarySum = Math.max(maxPrimarySum, Math.abs(sumF1));
    }
    expect(maxPrimarySum).toBeLessThan(1e-9);
  });

  it('closes discrete 720-deg P-V work integral to IMEP * V_d_cyl', () => {
    const rpm = 4500;
    const torque = 202;
    const g = resolveIceGeometry(icePreset);
    const t = computeIceCycleTelemetry(icePreset, rpm, torque, 1.0);
    const traces = sampleIceCycleTraces(icePreset, rpm, torque, 1.0, 144);
    const cylDispM3 = t.displacementM3 / g.cylinders;

    let pvWorkJ = 0;
    for (let i = 0; i < traces.length - 1; i += 1) {
      const pAvgPa = 0.5 * (traces[i].pressureBar + traces[i + 1].pressureBar) * 1e5 - ATM_PRESSURE_PA;
      const dVolM3 = (traces[i + 1].volumeCm3 - traces[i].volumeCm3) * 1e-6;
      pvWorkJ += pAvgPa * dVolM3;
    }

    const expectedWorkJ = t.imepPa * cylDispM3;
    expect(Math.abs(pvWorkJ - expectedWorkJ) / expectedWorkJ).toBeLessThan(0.03);
  });
});

describe('EV IPMSM dq-axis & thermal + SOC state', () => {
  it('conserves electrical power = mechanical + losses and engages field weakening above base speed', () => {
    const lowSpeed = computeEvDriveTelemetry(evPreset, 2000, 310, 0.85);
    const highSpeed = computeEvDriveTelemetry(evPreset, 11000, 130, 0.85);
    const regen = computeEvDriveTelemetry(evPreset, 5000, -120, 0.85);

    const pMechLow = 310 * rpmToRadPerSec(2000);
    const lossLow = lowSpeed.copperLossW + lowSpeed.coreLossW + lowSpeed.inverterLossW;
    expect(lowSpeed.electricalPowerW).toBeCloseTo(pMechLow + lossLow, 0);
    expect(lowSpeed.driveEfficiency).toBeGreaterThan(0.85);

    // High-speed region must inject stronger negative d-axis field-weakening current
    expect(highSpeed.idCurrentA).toBeLessThan(-80);
    expect(highSpeed.phaseVoltagePeakV).toBeLessThanOrEqual(800 / Math.sqrt(3) + 1.5);

    // Regen returns negative DC current and elevates terminal voltage above discharge
    expect(regen.dcCurrentA).toBeLessThan(0);
    expect(regen.terminalVoltageV).toBeGreaterThan(lowSpeed.terminalVoltageV);
  });

  it('integrates thermal temperature rise under heavy load and exact EV battery SOC delta', () => {
    const initEv = createInitialThermalState('EV');
    const nextEv = stepThermalState(initEv, 18000, 65000, 65, 10, 0.2, 'EV');
    expect(nextEv.coreTempC).toBeGreaterThan(initEv.coreTempC);
    const expectedSoc = 0.85 - (65000 * 0.2) / (65 * 3.6e6);
    expect(nextEv.batterySoc).toBeCloseTo(expectedSoc, 10);
  });
});

describe('SciPy DOP853 cross-verified launch trajectories', () => {
  it('matches DOP853 3s ICE Gear 1 launch and 4s EV launch within 1e-3 relative tolerance', () => {
    // ICE Gear 1, WOT, dt = 0.02 s for 3.0 s (150 RK4 steps)
    let vIce = 0;
    let aIce = 0;
    for (let i = 0; i < 150; i += 1) {
      const s = computePowertrainStep(icePreset, { throttle: 1, gearIndex: 0, roadGradeRad: 0 }, vIce, 0.02, aIce);
      vIce = s.speedMs;
      aIce = s.accelerationMs2;
    }
    expect(Math.abs(vIce - 10.522488) / 10.522488).toBeLessThan(1e-3);

    // EV single-speed, WOT, dt = 0.02 s for 4.0 s (200 RK4 steps)
    let vEv = 0;
    let aEv = 0;
    for (let i = 0; i < 200; i += 1) {
      const s = computePowertrainStep(evPreset, { throttle: 1, gearIndex: 0, roadGradeRad: 0 }, vEv, 0.02, aEv);
      vEv = s.speedMs;
      aEv = s.accelerationMs2;
    }
    expect(Math.abs(vEv - 17.003332) / 17.003332).toBeLessThan(1e-3);
  });

  it('models boosted cylinder pressure on 2.0L Turbo Coupe and deeper field weakening / AWD traction on 300 kW Track EV', () => {
    const naTelem = computeIceCycleTelemetry(icePreset, 4500, 202, 1.0);
    const turboTelem = computeIceCycleTelemetry(iceTurboPreset, 4500, 380, 1.0);
    expect(turboTelem.bmepPa).toBeGreaterThan(2.2e6);
    expect(turboTelem.peakCylinderPressurePa).toBeGreaterThan(100e5);
    expect(turboTelem.peakCylinderPressurePa).toBeGreaterThan(naTelem.peakCylinderPressurePa * 1.4);

    const turboPvTrace = sampleIceCycleTraces(iceTurboPreset, 4500, 380, 1.0, 72);
    const turboPeakTraceBar = Math.max(...turboPvTrace.map((pt) => pt.pressureBar));
    expect(turboPeakTraceBar).toBeGreaterThan(100);
    expect(turboPeakTraceBar).toBeLessThan(115);

    const turboPeak = computePowertrainStep(iceTurboPreset, { throttle: 1, gearIndex: 2, roadGradeRad: 0 }, 36.87, 0, 0);
    expect(turboPeak.enginePowerW).toBeGreaterThan(260000);

    const evTrackPeak = computeEvDriveTelemetry(evTrackPreset, 5510, 520, 0.85);
    const evBasePeak = computeEvDriveTelemetry(evPreset, 4620, 310, 0.85);
    expect(evTrackPeak.dcCurrentA).toBeGreaterThan(380);
    expect(evTrackPeak.dcCurrentA).toBeGreaterThan(evBasePeak.dcCurrentA * 1.7);

    const evTrackHighRpm = computeEvDriveTelemetry(evTrackPreset, 15000, 191, 0.85);
    expect(evTrackHighRpm.idCurrentA).toBeLessThan(-250);
    expect(evTrackHighRpm.phaseVoltagePeakV).toBeLessThanOrEqual(800 / Math.sqrt(3) + 1.5);

    const evTrackLaunch = computePowertrainStep(evTrackPreset, { throttle: 1, gearIndex: 0, roadGradeRad: 0 }, 0, 0, 0);
    expect(evTrackLaunch.maxTractiveForceN).toBeGreaterThan(17000);
  });
});
