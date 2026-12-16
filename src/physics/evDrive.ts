import type { EvDriveTelemetry, EvElectricsSpec, VehiclePreset } from '../types/powertrain';

const DEFAULT_EV_ELEC: EvElectricsSpec = {
  polePairs: 4,
  statorResistanceOhm: 0.022,
  dAxisInductanceH: 0.00018,
  qAxisInductanceH: 0.00042,
  fluxLinkageWb: 0.095,
  busVoltageV: 800,
  batteryInternalResistanceOhm: 0.095,
  batteryCapacityKwh: 65,
};

export function resolveEvElectrics(preset: VehiclePreset): EvElectricsSpec {
  return preset.evElectrics ?? DEFAULT_EV_ELEC;
}

/**
 * Computes steady-state IPMSM dq-axis currents, field-weakening voltage check,
 * copper/core/inverter losses, drive efficiency, and DC battery terminal state.
 */
export function computeEvDriveTelemetry(
  preset: VehiclePreset,
  motorRpm: number,
  motorTorqueNm: number,
  batterySoc = 0.85,
): EvDriveTelemetry {
  const e = resolveEvElectrics(preset);
  const omegaMech = (2 * Math.PI * Math.max(0, motorRpm)) / 60;
  const omegaElec = e.polePairs * omegaMech;
  const dL = e.dAxisInductanceH - e.qAxisInductanceH; // negative for IPM (salient Lq > Ld)
  const vMax = e.busVoltageV / Math.sqrt(3);

  const solveForId = (id: number): number => {
    const denom = 1.5 * e.polePairs * (e.fluxLinkageWb + dL * id);
    return Math.abs(denom) > 1e-6 ? motorTorqueNm / denom : 0;
  };

  // Start with MTPA initial estimate for id (negative when carrying torque)
  const iqBase = solveForId(0);
  const mtpaId =
    Math.abs(dL) > 1e-9
      ? (e.fluxLinkageWb - Math.sqrt(e.fluxLinkageWb * e.fluxLinkageWb + 8 * dL * dL * iqBase * iqBase)) /
        (4 * dL)
      : 0;
  let idCurrentA = Math.max(-450, Math.min(0, -Math.abs(mtpaId)));
  let iqCurrentA = solveForId(idCurrentA);

  const voltageAt = (id: number, iq: number): number => {
    const vd = e.statorResistanceOhm * id - omegaElec * e.qAxisInductanceH * iq;
    const vq = e.statorResistanceOhm * iq + omegaElec * (e.fluxLinkageWb + e.dAxisInductanceH * id);
    return Math.hypot(vd, vq);
  };

  // Deepen negative id when back-EMF exceeds inverter SVPWM circle V_max
  let vPhase = voltageAt(idCurrentA, iqCurrentA);
  if (vPhase > vMax && omegaElec > 1) {
    let lo = -Math.min(600, 0.96 * (e.fluxLinkageWb / Math.max(1e-6, e.dAxisInductanceH)));
    let hi = idCurrentA;
    for (let iter = 0; iter < 18; iter += 1) {
      const mid = 0.5 * (lo + hi);
      const iqMid = solveForId(mid);
      if (voltageAt(mid, iqMid) > vMax) {
        hi = mid;
      } else {
        lo = mid;
      }
    }
    idCurrentA = 0.5 * (lo + hi);
    iqCurrentA = solveForId(idCurrentA);
    vPhase = voltageAt(idCurrentA, iqCurrentA);
  }

  const iPhaseSq = idCurrentA * idCurrentA + iqCurrentA * iqCurrentA;
  const iRms = Math.sqrt(iPhaseSq / 2);

  const copperLossW = 1.5 * e.statorResistanceOhm * iPhaseSq;
  const fluxMag = Math.hypot(e.fluxLinkageWb + e.dAxisInductanceH * idCurrentA, e.qAxisInductanceH * iqCurrentA);
  const coreLossW = 0.00055 * omegaElec * fluxMag * omegaElec * fluxMag + 0.045 * omegaElec;
  const inverterLossW = 1.65 * iRms + 0.0055 * iPhaseSq + (Math.abs(motorTorqueNm) > 0.5 ? 180 : 35);
  const totalLossW = copperLossW + coreLossW + inverterLossW;

  const mechPowerW = motorTorqueNm * omegaMech;
  const rawElecPowerW = mechPowerW + totalLossW;

  // Battery open-circuit voltage gently scales with SOC [3.5V .. 4.15V per cell equiv]
  const vOc = e.busVoltageV * (0.91 + 0.12 * Math.max(0, Math.min(1, batterySoc)));
  let vTerm = vOc;
  let iDc = 0;
  for (let k = 0; k < 5; k += 1) {
    iDc = rawElecPowerW / Math.max(100, vTerm);
    vTerm = Math.max(e.busVoltageV * 0.65, vOc - iDc * e.batteryInternalResistanceOhm);
  }
  const electricalPowerW = iDc * vTerm;

  let driveEfficiency = 0;
  if (mechPowerW > 200 && electricalPowerW > 0) {
    driveEfficiency = Math.max(0, Math.min(0.99, mechPowerW / electricalPowerW));
  } else if (mechPowerW < -200) {
    driveEfficiency = Math.max(0, Math.min(0.98, Math.abs(electricalPowerW) / Math.abs(mechPowerW)));
  }

  return {
    idCurrentA,
    iqCurrentA,
    phaseVoltagePeakV: vPhase,
    copperLossW,
    coreLossW,
    inverterLossW,
    driveEfficiency,
    dcCurrentA: iDc,
    terminalVoltageV: vTerm,
    electricalPowerW,
    heatRejectionW: totalLossW,
  };
}
