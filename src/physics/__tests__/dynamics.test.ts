import { describe, expect, it } from 'vitest';
import { BUILT_IN_PRESETS, validatePreset } from '../../presets';
import { computeEvDriveTelemetry } from '../evDrive';
import { computeIceCycleTelemetry } from '../iceCycle';
import { computePowertrainStep, GRAVITY_MS2 } from '../solver';
import { createInitialThermalState, stepThermalState } from '../thermal';
import { AMBIENT_DISC_TEMP_C, stepDiscTemperatureC } from '../brakes';
import { createInitialTurboState, stepTurboState, TURBO_MAX_RPM } from '../turbo';

const iceNa = BUILT_IN_PRESETS.find((p) => p.id === 'ice-2l-na')!;
const iceTurbo = BUILT_IN_PRESETS.find((p) => p.id === 'ice-2l-turbo')!;
const ev150 = BUILT_IN_PRESETS.find((p) => p.id === 'ev-150kw')!;

describe('turbocharger spool ODE, boost lag & boosted cycle pressure', () => {
  it('stays disabled on NA ICE and EV presets and validates boostMaxPa', () => {
    const naStep = computePowertrainStep(iceNa, { throttle: 1, gearIndex: 2, roadGradeRad: 0 }, 25, 0.02);
    const evStep = computePowertrainStep(ev150, { throttle: 1, gearIndex: 0, roadGradeRad: 0 }, 25, 0.02);
    expect(naStep.turbo.enabled).toBe(false);
    expect(naStep.turbo.boostMaxPa).toBe(0);
    expect(naStep.turbo.boostPressurePa).toBe(0);
    expect(naStep.turbo.turboRpm).toBe(0);
    expect(naStep.turbo.boostTorqueFactor).toBe(1);
    expect(evStep.turbo.enabled).toBe(false);

    expect(iceTurbo.iceGeometry?.boostMaxPa).toBe(140000);
    expect(
      validatePreset({
        ...iceTurbo,
        iceGeometry: { ...iceTurbo.iceGeometry!, boostMaxPa: -1000 },
      }).ok,
    ).toBe(false);
  });

  it('models dynamic spool lag from cold start to wastegate-regulated 1.4 bar boost', () => {
    // Step turbo directly at 4500 RPM WOT and compare against exact exponential ODE
    let turbo = createInitialTurboState(iceTurbo);
    expect(turbo.enabled).toBe(true);
    expect(turbo.boostPressurePa).toBe(0);
    expect(turbo.boostTorqueFactor).toBeLessThan(0.7);

    const dt = 0.02;
    for (let i = 0; i < 25; i += 1) {
      turbo = stepTurboState(iceTurbo, turbo, 4500, 1.0, dt);
    }
    // After 0.5 s at 4500 RPM (tau = 0.445 s), turbo is mid-spool
    expect(turbo.boostPressurePa).toBeGreaterThan(30_000);
    expect(turbo.boostPressurePa).toBeLessThan(135_000);
    expect(turbo.turboRpm).toBeGreaterThan(80_000);
    expect(turbo.turboRpm).toBeLessThanOrEqual(TURBO_MAX_RPM);

    // Analytical omega(0.5) check for d_omega/dt = (omega_rated - omega)/tau
    const wIdle = (2 * Math.PI * 15_000) / 60;
    const wRated = (2 * Math.PI * 155_000) / 60;
    const tau = 0.85 - 0.45 * (4500 / 5000);
    const wExpected = wRated + (wIdle - wRated) * Math.exp(-0.5 / tau);
    expect(Math.abs(turbo.turboOmegaRadS - wExpected) / wExpected).toBeLessThan(1e-4);

    // Continue to 3.0 s steady-state regulated boost
    for (let i = 0; i < 125; i += 1) {
      turbo = stepTurboState(iceTurbo, turbo, 4500, 1.0, dt);
    }
    expect(turbo.boostPressurePa).toBeGreaterThan(139_500);
    expect(turbo.boostPressurePa).toBeLessThanOrEqual(140_000);
    expect(turbo.wastegateDuty).toBeGreaterThan(0.2);
    expect(turbo.chargeAirTempC).toBeGreaterThan(45);
    expect(turbo.boostTorqueFactor).toBeGreaterThan(0.99);

    // Closed throttle blows off boost quickly
    for (let i = 0; i < 25; i += 1) {
      turbo = stepTurboState(iceTurbo, turbo, 4500, 0.0, dt);
    }
    expect(turbo.boostPressurePa).toBeLessThan(30_000);
  });

  it('couples live boost into powertrain launch lag and peak cylinder pressure', () => {
    const t0 = computePowertrainStep(iceTurbo, { throttle: 1, gearIndex: 1, roadGradeRad: 0 }, 15, 0.02, 0);
    let state = t0;
    for (let i = 0; i < 80; i += 1) {
      state = computePowertrainStep(
        iceTurbo,
        { throttle: 1, gearIndex: 1, roadGradeRad: 0 },
        state.speedMs,
        0.02,
        state.accelerationMs2,
        state,
      );
    }
    expect(state.turbo.boostPressurePa).toBeGreaterThan(t0.turbo.boostPressurePa + 80_000);
    expect(state.turbo.boostTorqueFactor).toBeGreaterThan(t0.turbo.boostTorqueFactor);

    const unboostedCycle = computeIceCycleTelemetry(iceTurbo, 4500, 220, 1.0, 0);
    const boostedCycle = computeIceCycleTelemetry(iceTurbo, 4500, 380, 1.0, 140_000);
    expect(boostedCycle.peakCylinderPressurePa).toBeGreaterThan(unboostedCycle.peakCylinderPressurePa * 1.4);
  });
});

describe('blended EV regen + hydraulic braking and rotor thermal model', () => {
  it('recovers battery SOC on EV regen braking and blends hydraulic brakes at high demand', () => {
    const regenStep = computePowertrainStep(
      ev150,
      { throttle: 0, gearIndex: 0, roadGradeRad: 0, brakePedal: 0.75 },
      28,
      0.02,
      -5,
    );
    expect(regenStep.brakes.regenBrakeForceN).toBeGreaterThan(2500);
    expect(regenStep.brakes.hydraulicBrakeForceN).toBeGreaterThan(2000);
    expect(regenStep.brakes.regenTorqueNm).toBeGreaterThan(100);
    expect(regenStep.brakes.regenPowerW).toBeGreaterThan(50_000);
    expect(regenStep.engineTorqueNm).toBeCloseTo(-regenStep.brakes.regenTorqueNm, 4);

    const initTherm = createInitialThermalState('EV');
    const evDrive = computeEvDriveTelemetry(ev150, regenStep.engineRpm, regenStep.engineTorqueNm, initTherm.batterySoc);
    expect(evDrive.electricalPowerW).toBeLessThan(-40_000);
    const nextTherm = stepThermalState(
      initTherm,
      evDrive.heatRejectionW,
      evDrive.electricalPowerW,
      ev150.evElectrics!.batteryCapacityKwh,
      regenStep.speedMs,
      0.5,
      'EV',
    );
    expect(nextTherm.batterySoc).toBeGreaterThan(initTherm.batterySoc);
  });

  it('heats hydraulic brake discs into 300-520 C glow on a single 200->0 km/h stop and cools faster at speed', () => {
    const v200Kmh = 200 / 3.6;
    let state = computePowertrainStep(
      iceTurbo,
      { throttle: 0, gearIndex: 3, roadGradeRad: 0, brakePedal: 1.0 },
      v200Kmh,
      0.02,
      -10,
    );
    for (let i = 0; i < 300 && state.speedMs > 0.05; i += 1) {
      state = computePowertrainStep(
        iceTurbo,
        { throttle: 0, gearIndex: 3, roadGradeRad: 0, brakePedal: 1.0 },
        state.speedMs,
        0.02,
        state.accelerationMs2,
        state,
      );
    }
    expect(state.speedMs).toBeLessThan(0.1);
    expect(state.brakes.discTempC).toBeGreaterThan(300);
    expect(state.brakes.discTempC).toBeLessThan(520);

    // Speed-dependent convective + radiative cooling
    const hotStart = 420;
    const cooledStatic = stepDiscTemperatureC(hotStart, 0, 0, 0.25);
    const cooledFast = stepDiscTemperatureC(hotStart, 0, 40, 0.25);
    expect(cooledStatic).toBeLessThan(hotStart);
    expect(cooledFast).toBeLessThan(cooledStatic);
    expect(stepDiscTemperatureC(AMBIENT_DISC_TEMP_C, 0, 20, 0.25)).toBe(AMBIENT_DISC_TEMP_C);

    // Static brake hold on 10 deg incline
    const held = computePowertrainStep(
      iceNa,
      { throttle: 0, gearIndex: 0, roadGradeRad: (10 * Math.PI) / 180, brakePedal: 1.0 },
      0,
      0.02,
    );
    expect(held.forces.netForceN).toBeCloseTo(0, 6);
    expect(held.accelerationMs2).toBe(0);
  });
});

describe('suspension weight transfer, squat/dive pitch & tire slip', () => {
  it('produces positive squat pitch on launch and negative dive pitch under hard braking', () => {
    const accel = computePowertrainStep(
      iceTurbo,
      { throttle: 1, gearIndex: 0, roadGradeRad: 0 },
      10,
      0,
      6.0,
    );
    expect(accel.accelerationMs2).toBeGreaterThan(4.0);
    expect(accel.chassisDynamics.frontLoadFraction + accel.chassisDynamics.rearLoadFraction).toBeCloseTo(1, 9);
    expect(accel.chassisDynamics.rearLoadFraction).toBeGreaterThan(1 - iceTurbo.frontWeightFraction!);
    expect(accel.chassisDynamics.rearCompM).toBeGreaterThan(0);
    expect(accel.chassisDynamics.frontCompM).toBeLessThan(0);
    expect(accel.chassisDynamics.pitchRad).toBeGreaterThan(0);
    expect(accel.chassisDynamics.tireSlipRatio).toBeGreaterThan(0);

    // Analytical deltaFz check
    const expectedDeltaFz = (iceTurbo.massKg * accel.accelerationMs2 * iceTurbo.cgHeightM!) / iceTurbo.wheelbaseM!;
    const totalN = iceTurbo.massKg * GRAVITY_MS2;
    expect(accel.chassisDynamics.rearNormalForceN).toBeCloseTo(
      (1 - iceTurbo.frontWeightFraction!) * totalN + expectedDeltaFz,
      2,
    );

    const brake = computePowertrainStep(
      iceTurbo,
      { throttle: 0, gearIndex: 3, roadGradeRad: 0, brakePedal: 1.0 },
      35,
      0,
      -10.0,
    );
    expect(brake.accelerationMs2).toBeLessThan(-9.0);
    expect(brake.chassisDynamics.frontLoadFraction + brake.chassisDynamics.rearLoadFraction).toBeCloseTo(1, 9);
    expect(brake.chassisDynamics.frontLoadFraction).toBeGreaterThan(iceTurbo.frontWeightFraction!);
    expect(brake.chassisDynamics.frontCompM).toBeGreaterThan(0);
    expect(brake.chassisDynamics.rearCompM).toBeLessThan(0);
    expect(brake.chassisDynamics.pitchRad).toBeLessThan(0);
    expect(brake.chassisDynamics.tireSlipRatio).toBeLessThan(0);
  });
});
