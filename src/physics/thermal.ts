import type { PowertrainMode, ThermalState } from '../types/powertrain';

export function createInitialThermalState(mode: PowertrainMode): ThermalState {
  return mode === 'ICE'
    ? { coreTempC: 84.0, auxTempC: 88.0, batterySoc: 1.0 }
    : { coreTempC: 42.0, auxTempC: 36.0, batterySoc: 0.85 };
}

/**
 * Steps lumped thermal capacitances (Coolant/Oil in ICE; Stator/SiC Inverter + Battery SOC in EV).
 * Uses strict SI time step (dt in s), signed electrical power (W; negative recovers EV SOC via regen),
 * thermal heat rejection (W), vehicle speed (m/s), and battery capacity (kWh).
 */
export function stepThermalState(
  prev: ThermalState,
  heatRejectionW: number,
  electricalPowerW: number,
  batteryCapacityKwh: number,
  speedMs: number,
  dtSec: number,
  mode: PowertrainMode,
): ThermalState {
  const dt = Math.max(0, Math.min(dtSec, 0.25));
  if (dt === 0) return prev;

  const ambientC = 22.0;
  const airflowFactor = 1.0 + 0.045 * Math.max(0, speedMs);

  let coreTempC = prev.coreTempC;
  let auxTempC = prev.auxTempC;

  if (mode === 'ICE') {
    const cCoolantJK = 28000;
    const cOilJK = 18000;
    const thermostatOpen = prev.coreTempC > 88.0 ? 1 + (prev.coreTempC - 88.0) * 0.22 : 0.25;
    const radRejectW = 240 * thermostatOpen * airflowFactor * Math.max(0, prev.coreTempC - ambientC);
    const oilCoolW = 75 * airflowFactor * Math.max(0, prev.auxTempC - prev.coreTempC * 0.85 - 8);
    coreTempC += ((0.72 * heatRejectionW - radRejectW) / cCoolantJK) * dt;
    auxTempC += ((0.28 * heatRejectionW - oilCoolW) / cOilJK) * dt;
  } else {
    const cStatorJK = 22000;
    const cInverterJK = 7500;
    const statorCoolW = 195 * airflowFactor * Math.max(0, prev.coreTempC - ambientC);
    const invCoolW = 135 * airflowFactor * Math.max(0, prev.auxTempC - ambientC);
    coreTempC += ((0.68 * heatRejectionW - statorCoolW) / cStatorJK) * dt;
    auxTempC += ((0.32 * heatRejectionW - invCoolW) / cInverterJK) * dt;
  }

  let batterySoc = prev.batterySoc;
  if (mode === 'EV' && batteryCapacityKwh > 0) {
    const capacityJ = batteryCapacityKwh * 3.6e6;
    batterySoc = Math.max(0.05, Math.min(1.0, prev.batterySoc - (electricalPowerW * dt) / capacityJ));
  }

  return {
    coreTempC: Math.max(ambientC, Math.min(145, coreTempC)),
    auxTempC: Math.max(ambientC, Math.min(155, auxTempC)),
    batterySoc,
  };
}
