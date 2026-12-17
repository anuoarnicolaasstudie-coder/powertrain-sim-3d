import type { IceCycleTelemetry, IceGeometrySpec, VehiclePreset } from '../types/powertrain';

export const ATM_PRESSURE_PA = 101325;
export const FUEL_LHV_J_KG = 44.0e6;
const GAMMA_COMP = 1.32;
const GAMMA_EXP = 1.30;

const DEFAULT_ICE_GEOM: IceGeometrySpec = {
  cylinders: 4,
  boreM: 0.086,
  strokeM: 0.086,
  conRodLengthM: 0.144,
  compressionRatio: 11.2,
  reciprocatingMassKg: 0.54,
  firingOrder: [1, 3, 4, 2],
};

export interface SliderCrankSample {
  pistonPinYM: number;
  displacementFromTdcM: number;
  pistonVelMs: number;
  pistonAccelMs2: number;
  dPinYdThetaM: number;
  primaryForceN: number;
  secondaryForceN: number;
}

export interface IceCycleTracePoint {
  crankDeg: number;
  volumeCm3: number;
  pressureBar: number;
  cyl1TorqueNm: number;
  totalGasTorqueNm: number;
  totalInertialTorqueNm: number;
  totalNetTorqueNm: number;
}

export function resolveIceGeometry(preset: VehiclePreset): IceGeometrySpec {
  return preset.iceGeometry ?? DEFAULT_ICE_GEOM;
}

export function computeSliderCrank(
  thetaRad: number,
  crankRadiusM: number,
  conRodLengthM: number,
  omegaRadS: number,
  recipMassKg: number,
): SliderCrankSample {
  const lambda = crankRadiusM / Math.max(1e-6, conRodLengthM);
  const sT = Math.sin(thetaRad);
  const cT = Math.cos(thetaRad);
  const cosBeta = Math.sqrt(Math.max(1e-4, 1 - lambda * lambda * sT * sT));
  const pistonPinYM = crankRadiusM * cT + conRodLengthM * cosBeta;
  const displacementFromTdcM = crankRadiusM + conRodLengthM - pistonPinYM;
  const dPinYdThetaM = -crankRadiusM * sT - (crankRadiusM * lambda * sT * cT) / cosBeta;
  const pistonVelMs = omegaRadS * dPinYdThetaM;
  const omega2 = omegaRadS * omegaRadS;
  const pistonAccelMs2 = -crankRadiusM * omega2 * (cT + lambda * Math.cos(2 * thetaRad));
  const primaryForceN = recipMassKg * crankRadiusM * omega2 * cT;
  const secondaryForceN = recipMassKg * crankRadiusM * omega2 * lambda * Math.cos(2 * thetaRad);
  return {
    pistonPinYM,
    displacementFromTdcM,
    pistonVelMs,
    pistonAccelMs2,
    dPinYdThetaM,
    primaryForceN,
    secondaryForceN,
  };
}

function normalizedPressureShape(theta720Rad: number, rc: number, throttle: number): number {
  const th = ((theta720Rad % (4 * Math.PI)) + 4 * Math.PI) % (4 * Math.PI);
  const r = 0.043;
  const l = 0.144;
  const s = r * (1 - Math.cos(th)) + l * (1 - Math.sqrt(Math.max(1e-4, 1 - (r / l) ** 2 * Math.sin(th) ** 2)));
  const volRatio = 1 + (rc - 1) * (s / (2 * r));
  const intakeP = ATM_PRESSURE_PA * (0.38 + 0.60 * throttle);

  // Combustion TDC at 360 deg (2*pi)
  if (th < Math.PI) {
    // Intake stroke (0 -> pi): mild pumping vacuum
    return intakeP;
  }
  if (th < 2 * Math.PI) {
    // Compression stroke (pi -> 2*pi): polytropic rise from BDC to TDC
    const pBdc = intakeP * Math.pow(rc / volRatio, GAMMA_COMP);
    const phiCombStart = (345 * Math.PI) / 180;
    if (th <= phiCombStart) return pBdc;
    const burnFrac = 1 - Math.exp(-5 * ((th - phiCombStart) / ((45 * Math.PI) / 180)) ** 3);
    return pBdc + burnFrac * 0.25; // marker scaled below
  }
  if (th < 3 * Math.PI) {
    // Power stroke (2*pi -> 3*pi)
    const expScale = Math.pow(1 / volRatio, GAMMA_EXP);
    return intakeP + (1 - Math.exp(-5 * ((th - (345 * Math.PI) / 180) / ((45 * Math.PI) / 180)) ** 3)) * expScale;
  }
  return ATM_PRESSURE_PA * 1.05;
}

export function computeIceCycleTelemetry(
  preset: VehiclePreset,
  engineRpm: number,
  brakeTorqueNm: number,
  throttle: number,
): IceCycleTelemetry {
  const g = resolveIceGeometry(preset);
  const area = 0.25 * Math.PI * g.boreM * g.boreM;
  const dispM3 = g.cylinders * area * g.strokeM;
  const safeRpm = Math.max(0, engineRpm);
  const omegaRadS = (2 * Math.PI * safeRpm) / 60;
  const meanPistonSpeedMs = (2 * g.strokeM * safeRpm) / 60;

  const bmepPa = (4 * Math.PI * brakeTorqueNm) / dispM3;
  const fmepPa = 85000 + 6800 * meanPistonSpeedMs + 380 * meanPistonSpeedMs * meanPistonSpeedMs;
  const imepPa = Math.max(0, bmepPa + fmepPa);

  const mechEff =
    brakeTorqueNm > 0 && imepPa > 0 ? Math.max(0, Math.min(0.95, bmepPa / imepPa)) : 0;
  const baseOttoEff = 1 - Math.pow(1 / g.compressionRatio, 0.30);
  const indicatedEff = baseOttoEff * (0.72 + 0.14 * Math.max(0.15, throttle));
  const brakeThermalEff = brakeTorqueNm > 0 ? indicatedEff * mechEff : 0;

  const mechPowerW = Math.max(0, brakeTorqueNm * omegaRadS);
  const idleFuelW = 5500;
  const fuelPowerW = brakeThermalEff > 0.05 ? mechPowerW / brakeThermalEff : idleFuelW;
  const bsfcKgPerJ = mechPowerW > 100 ? (fuelPowerW / FUEL_LHV_J_KG) / mechPowerW : 0;
  const heatRejectionW = Math.max(idleFuelW, (fuelPowerW - mechPowerW) * 0.58);

  const r = g.strokeM * 0.5;
  const lambda = r / g.conRodLengthM;
  const primaryShakePeakN = g.cylinders === 4 ? 0 : g.reciprocatingMassKg * r * omegaRadS * omegaRadS;
  const secondaryShakePeakN = g.cylinders * g.reciprocatingMassKg * r * omegaRadS * omegaRadS * lambda;

  const peakBase = ATM_PRESSURE_PA * Math.pow(g.compressionRatio, GAMMA_COMP) * (0.45 + 0.55 * throttle);
  const peakCylinderPressurePa = Math.max(ATM_PRESSURE_PA, peakBase + Math.max(0, imepPa) * 3.4);

  return {
    displacementM3: dispM3,
    meanPistonSpeedMs,
    bmepPa,
    fmepPa,
    imepPa,
    mechanicalEfficiency: mechEff,
    peakCylinderPressurePa,
    thermalEfficiency: brakeThermalEff,
    bsfcKgPerJ,
    heatRejectionW,
    primaryShakePeakN,
    secondaryShakePeakN,
  };
}

export function sampleIceCycleTraces(
  preset: VehiclePreset,
  engineRpm: number,
  brakeTorqueNm: number,
  throttle: number,
  numPoints = 72,
): IceCycleTracePoint[] {
  const g = resolveIceGeometry(preset);
  const telem = computeIceCycleTelemetry(preset, engineRpm, brakeTorqueNm, throttle);
  const area = 0.25 * Math.PI * g.boreM * g.boreM;
  const cylDispM3 = area * g.strokeM;
  const vClM3 = cylDispM3 / (g.compressionRatio - 1);
  const r = g.strokeM * 0.5;
  const omega = (2 * Math.PI * Math.max(0, engineRpm)) / 60;
  const phaseOffsets = [0, 3 * Math.PI, Math.PI, 2 * Math.PI];

  // Calibrate Wiebe combustion boost scale so closed P-V work matches imepPa * V_d_cyl
  const intakeP = ATM_PRESSURE_PA * (0.4 + 0.58 * throttle);
  const tdcBurnStart = (346 * Math.PI) / 180;
  const burnDur = (42 * Math.PI) / 180;
  const rawPressure = (th: number, boost: number): number => {
    const a = ((th % (4 * Math.PI)) + 4 * Math.PI) % (4 * Math.PI);
    const kin = computeSliderCrank(a, r, g.conRodLengthM, 0, 0);
    const vRatio = (vClM3 + area * kin.displacementFromTdcM) / vClM3;
    if (a < Math.PI) return intakeP;
    if (a <= tdcBurnStart) return intakeP * Math.pow(g.compressionRatio / vRatio, GAMMA_COMP);
    if (a < 3 * Math.PI) {
      const xb = 1 - Math.exp(-5 * Math.min(1, (a - tdcBurnStart) / burnDur) ** 3);
      const motored = intakeP * Math.pow(g.compressionRatio / vRatio, GAMMA_EXP);
      return motored + boost * xb * Math.pow(1 / vRatio, 1.2);
    }
    return ATM_PRESSURE_PA * 1.04;
  };

  const integSteps = Math.max(numPoints, 360);
  const dTheta = (4 * Math.PI) / integSteps;
  let wBase = 0;
  let wUnit = 0;
  for (let k = 0; k < integSteps; k += 1) {
    const a = (k + 0.5) * dTheta;
    const dPin = computeSliderCrank(a, r, g.conRodLengthM, 0, 0).dPinYdThetaM;
    const dV = area * (-dPin) * dTheta;
    wBase += (rawPressure(a, 0) - ATM_PRESSURE_PA) * dV;
    wUnit += (rawPressure(a, 1) - rawPressure(a, 0)) * dV;
  }
  const targetWorkJ = Math.max(0, telem.imepPa) * cylDispM3;
  const boostPa = wUnit > 1e-12 ? Math.max(0, (targetWorkJ - wBase) / wUnit) : 0;

  // Build ordered crank angles with fine 2-deg sampling around firing TDC (340..420 deg)
  const baseStepDeg = 720 / numPoints;
  const degSet = new Set<number>();
  for (let k = 0; k <= numPoints; k += 1) {
    degSet.add(Math.round(k * baseStepDeg));
  }
  for (let d = 340; d <= 420; d += 2) {
    degSet.add(d);
  }
  const crankAnglesDeg = Array.from(degSet).sort((a, b) => a - b);

  void normalizedPressureShape;
  const rows: IceCycleTracePoint[] = [];
  for (const deg of crankAnglesDeg) {
    const th = (deg * Math.PI) / 180;
    const kin1 = computeSliderCrank(th, r, g.conRodLengthM, omega, g.reciprocatingMassKg);
    const p1 = rawPressure(th, boostPa);
    const cyl1TorqueNm = (p1 - ATM_PRESSURE_PA) * area * (-kin1.dPinYdThetaM);

    let totalGas = 0;
    let totalInert = 0;
    for (let c = 0; c < g.cylinders; c += 1) {
      const thC = th + (phaseOffsets[c] ?? 0);
      const kinC = computeSliderCrank(thC, r, g.conRodLengthM, omega, g.reciprocatingMassKg);
      const pC = rawPressure(thC, boostPa);
      totalGas += (pC - ATM_PRESSURE_PA) * area * (-kinC.dPinYdThetaM);
      totalInert += -g.reciprocatingMassKg * kinC.pistonAccelMs2 * (-kinC.dPinYdThetaM);
    }

    rows.push({
      crankDeg: Math.round(deg),
      volumeCm3: Number(((vClM3 + area * kin1.displacementFromTdcM) * 1e6).toFixed(1)),
      pressureBar: Number((p1 / 1e5).toFixed(2)),
      cyl1TorqueNm: Number(cyl1TorqueNm.toFixed(1)),
      totalGasTorqueNm: Number(totalGas.toFixed(1)),
      totalInertialTorqueNm: Number(totalInert.toFixed(1)),
      totalNetTorqueNm: Number((totalGas + totalInert).toFixed(1)),
    });
  }
  return rows;
}
