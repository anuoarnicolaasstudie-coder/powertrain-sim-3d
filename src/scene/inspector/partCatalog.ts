import type { PowertrainMode, SimState } from '../../types/powertrain';
import cadMeta from '../assets/cadMetadata.json';
import { buildStaticPartSpecs } from './partSpecs';

export interface TelemetryDatum {
  label: string;
  value: string;
}

export interface PartInspectionInfo {
  id: string;
  title: string;
  subsystem: string;
  material: string;
  dimension: string;
  telemetry: TelemetryDatum[];
}

const STATIC_SPECS = buildStaticPartSpecs(
  cadMeta.ice.boreM * 1000,
  cadMeta.ice.strokeM * 1000,
  cadMeta.ice.rodLengthM * 1000,
  (cadMeta.ice.valveAngleRad * 180) / Math.PI,
  cadMeta.ice.maxValveLiftM * 1000,
  cadMeta.ev.statorOdMm,
  cadMeta.ev.rotorOdMm,
  cadMeta.ev.poleCount,
  cadMeta.wheel.tireRadiusMm * 2,
);

function matchKey(rawName: string): string | null {
  const n = rawName.trim();
  if (!n) return null;
  if (STATIC_SPECS[n]) return n;
  if (/^Piston_\d+$/i.test(n)) return 'Piston';
  if (/^ConRod_\d+$/i.test(n)) return 'ConRod';
  if (/^Valve_/i.test(n)) return 'Valve';
  if (/^Synchro_/i.test(n)) return 'Synchro';
  if (/^ShiftFork_/i.test(n)) return 'ShiftFork';
  if (/^(MainGear|CounterGear)_\d+$/i.test(n)) {
    return n.startsWith('Main') ? 'OutputShaft' : 'CounterShaft';
  }
  if (/^SelectorRail/i.test(n)) return 'ShiftFork';
  if (/^InputGear/i.test(n)) return 'InputShaft';
  if (/^OutputGear/i.test(n)) return 'OutputShaft';
  if (/^Countershaft/i.test(n)) return 'CounterShaft';
  if (/^DiffRing/i.test(n)) return 'DiffRingCarrier';
  if (/^ExhaustHeader/i.test(n)) return 'ExhaustHeader';
  if (/^Wheel_[LR]_Tire$/i.test(n)) return 'WheelTire';
  if (/^Wheel_[LR]$/i.test(n)) return 'Wheel';
  if (/^Rotor_[LR](_Hat)?$/i.test(n)) return 'BrakeRotor';
  if (/^Inverter(Coldplate|SiCModules|Caps|GatePcb)$/i.test(n)) return 'InverterInternals';
  if (/^Caliper_[LR]$/i.test(n)) return 'Caliper';
  if (/^Upright_[LR]$/i.test(n)) return 'Upright';
  return null;
}

export function resolveInspectablePartName(
  obj: { name?: string; parent?: unknown } | null,
): string | null {
  let cur = obj as { name?: string; parent?: { name?: string; parent?: unknown } | null } | null;
  while (cur) {
    if (cur.name && matchKey(cur.name)) {
      return cur.name;
    }
    cur = (cur.parent as typeof cur) ?? null;
  }
  return null;
}

export function buildPartInspectionInfo(
  partName: string,
  simState: SimState,
  mode: PowertrainMode,
  coreTempC: number,
  gearRatio: number,
): PartInspectionInfo | null {
  const key = matchKey(partName);
  if (!key) return null;
  const spec = STATIC_SPECS[key];
  const rpm = Math.round(simState.engineRpm);
  const wheelRpm = Math.round((simState.wheelOmegaRadS * 30) / Math.PI);
  const shaftRpm = Math.round(rpm / Math.max(0.1, gearRatio));
  const powerKw = (simState.enginePowerW / 1000).toFixed(1);

  let telemetry: TelemetryDatum[];
  switch (spec.kind) {
    case 'ice-valvetrain':
      telemetry = [
        { label: 'CAM SPEED', value: `${Math.round(rpm * 0.5)} RPM` },
        { label: 'TORQUE', value: `${simState.engineTorqueNm.toFixed(0)} N·m` },
        { label: 'COOLANT', value: `${coreTempC.toFixed(0)} °C` },
      ];
      break;
    case 'ice-exhaust':
      telemetry = [
        { label: 'HEADER', value: `${(coreTempC + Math.abs(simState.enginePowerW) * 0.0022).toFixed(0)} °C` },
        { label: 'POWER', value: `${powerKw} kW` },
        { label: 'SPEED', value: `${rpm} RPM` },
      ];
      break;
    case 'ice-air':
      telemetry = [
        { label: 'SPEED', value: `${rpm} RPM` },
        { label: 'TORQUE', value: `${simState.engineTorqueNm.toFixed(0)} N·m` },
        { label: 'POWER', value: `${powerKw} kW` },
      ];
      break;
    case 'ev-rotor':
    case 'ev-stator':
    case 'ev-inverter':
      telemetry = [
        { label: 'SPEED', value: `${rpm} RPM` },
        { label: 'TORQUE', value: `${simState.engineTorqueNm.toFixed(0)} N·m` },
        { label: 'INVERTER', value: `${coreTempC.toFixed(0)} °C` },
      ];
      break;
    case 'gearbox':
      telemetry = [
        { label: mode === 'ICE' ? `GEAR G${simState.gearIndex + 1}` : 'EV 1-SPD', value: `${gearRatio.toFixed(2)}:1` },
        { label: 'SHAFT', value: `${shaftRpm} RPM` },
        { label: 'TORQUE', value: `${(simState.engineTorqueNm * gearRatio).toFixed(0)} N·m` },
      ];
      break;
    case 'diff':
      telemetry = [
        { label: 'FINAL', value: `${simState.finalDriveRatio.toFixed(2)}:1` },
        { label: 'TORQUE', value: `${simState.wheelTorqueNm.toFixed(0)} N·m` },
        { label: 'WHEEL', value: `${wheelRpm} RPM` },
      ];
      break;
    case 'wheel':
      telemetry = [
        { label: 'WHEEL', value: `${wheelRpm} RPM` },
        { label: 'TRACTIVE', value: `${(simState.forces.tractiveForceN / 1000).toFixed(2)} kN` },
        { label: 'SPEED', value: `${(simState.speedMs * 3.6).toFixed(1)} km/h` },
      ];
      break;
    default:
      telemetry = [
        { label: 'SPEED', value: `${rpm} RPM` },
        { label: 'TORQUE', value: `${simState.engineTorqueNm.toFixed(0)} N·m` },
        { label: 'COOLANT', value: `${coreTempC.toFixed(0)} °C` },
      ];
      break;
  }

  return {
    id: partName,
    title: spec.title,
    subsystem: spec.subsystem,
    material: spec.material,
    dimension: spec.dimension,
    telemetry,
  };
}
