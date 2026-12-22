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
  cadMeta.ev.slotCount,
  cadMeta.wheel.tireRadiusMm * 2,
);

/** Museum-cutaway twins (`Block_Section`…) report as the part they belong to. */
const partName = (rawName: string): string => rawName.trim().replace(/_Section$/, '');

function matchKey(rawName: string): string | null {
  const n = partName(rawName);
  if (!n) return null;
  if (STATIC_SPECS[n]) return n;
  if (/^Piston_\d+$/i.test(n)) return 'Piston';
  if (/^ConRod_\d+$/i.test(n)) return 'ConRod';
  if (/^ValveSpring_/i.test(n)) return 'ValveSpring';
  if (/^Valve_/i.test(n)) return 'Valve';
  if (/^(Synchro|BlockerRings)_/i.test(n)) return 'Synchro';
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
  if (/^EvEndShield/i.test(n)) return 'EvMotor';
  if (/^Inverter(?!Cover)/i.test(n)) return 'InverterInternals';
  if (/^Caliper_[LR]$/i.test(n)) return 'Caliper';
  if (/^Upright_[LR]$/i.test(n)) return 'Upright';
  if (/^Turbo(Housing|Compressor|Wastegate|OilFeed)/i.test(n)) return 'TurboHousing';
  if (/^TurboWheel/i.test(n)) return 'TurboWheel';
  if (/^Pulley/i.test(n)) return 'Accessories';
  if (/^(TimingChain|ChainLink)/i.test(n)) return 'TimingDrive';
  if (/^FuelInjector/i.test(n)) return 'FuelSystem';
  if (/^SumpDrain/i.test(n)) return 'OilPan';
  if (/^ChassisSubframe/i.test(n)) return 'ChassisSubframe';
  if (/^ChassisMonocoque/i.test(n)) return 'ChassisMonocoque';
  if (/^RearSusp_[LR]/i.test(n)) return 'RearSusp';
  if (/^Coilover_[LR]/i.test(n)) return 'Coilover';
  if (/^(IceCoolingExhaust|IceExhaustPipes)/i.test(n)) return 'IceCoolingExhaust';
  if (/^EvBattery(Pack|HvBusbars)/i.test(n)) return 'EvBatteryPack';
  if (/^(FrontAxleSteering|FrontWheel|FrontCalipers)/i.test(n)) return 'FrontAxleSteering';
  return null;
}

export function resolveInspectablePartName(
  obj: { name?: string; parent?: unknown } | null,
): string | null {
  let cur = obj as { name?: string; parent?: { name?: string; parent?: unknown } | null } | null;
  while (cur) {
    if (cur.name && matchKey(cur.name)) {
      return partName(cur.name);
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
    case 'ice-turbo':
      telemetry = [
        { label: 'BOOST', value: `${(simState.turbo.boostPressurePa / 1e5).toFixed(2)} bar` },
        { label: 'TURBO', value: `${Math.round(simState.turbo.turboRpm).toLocaleString()} RPM` },
        { label: 'IAT', value: `${simState.turbo.chargeAirTempC.toFixed(0)} °C` },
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
    case 'ev-battery':
      telemetry = [
        { label: 'REGEN', value: `${(simState.brakes.regenPowerW / 1000).toFixed(1)} kW` },
        { label: 'SPEED', value: `${(simState.speedMs * 3.6).toFixed(1)} km/h` },
        { label: 'PACK', value: `${coreTempC.toFixed(0)} °C` },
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
    case 'brake':
      telemetry = [
        { label: 'DISC TEMP', value: `${simState.brakes.discTempC.toFixed(0)} °C` },
        { label: 'HYDRAULIC', value: `${(simState.brakes.hydraulicPowerW / 1000).toFixed(1)} kW` },
        { label: 'REGEN', value: `${(simState.brakes.regenPowerW / 1000).toFixed(1)} kW` },
      ];
      break;
    case 'chassis':
      telemetry = [
        { label: 'PITCH', value: `${((simState.chassisDynamics.pitchRad * 180) / Math.PI).toFixed(2)}°` },
        {
          label: 'LOAD F/R',
          value: `${Math.round(simState.chassisDynamics.frontLoadFraction * 100)}/${Math.round(simState.chassisDynamics.rearLoadFraction * 100)}%`,
        },
        { label: 'SLIP', value: `${(simState.chassisDynamics.tireSlipRatio * 100).toFixed(1)}%` },
      ];
      break;
    case 'suspension':
      telemetry = [
        { label: 'REAR COMP', value: `${(simState.chassisDynamics.rearCompM * 1000).toFixed(1)} mm` },
        { label: 'REAR LOAD', value: `${(simState.chassisDynamics.rearNormalForceN / 1000).toFixed(2)} kN` },
        { label: 'PITCH', value: `${((simState.chassisDynamics.pitchRad * 180) / Math.PI).toFixed(2)}°` },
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
