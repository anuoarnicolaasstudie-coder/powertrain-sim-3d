export type ModelSlotId = 'ice' | 'ev' | 'gearbox' | 'wheel' | 'chassis';

export interface ModelSlotConfig {
  id: ModelSlotId;
  label: string;
  defaultPath: string;
  requiredNodes: readonly string[];
  description: string;
}

export interface CustomAssetEntry {
  url: string;
  fileName: string;
  scale: number;
  offsetY: number;
}

export interface HybridModelValidation {
  foundNodes: string[];
  missingNodes: string[];
  triangleCount: number;
  valid: boolean;
  error: string | null;
}

export const MODEL_SLOTS: Record<ModelSlotId, ModelSlotConfig> = {
  ice: {
    id: 'ice',
    label: 'ICE 4-Cyl Assembly',
    defaultPath: 'models/ice-i4.glb',
    requiredNodes: [
      'Crankshaft',
      'Flywheel',
      'Piston_1',
      'Piston_2',
      'Piston_3',
      'Piston_4',
      'ConRod_1',
      'ConRod_2',
      'ConRod_3',
      'ConRod_4',
    ],
    description: 'Inline-4 block, crankshaft, flywheel, 4 pistons & connecting rods (+X fwd, +Y up).',
  },
  ev: {
    id: 'ev',
    label: 'EV Traction Motor',
    defaultPath: 'models/ev-motor.glb',
    requiredNodes: ['EvMotor', 'Rotor'],
    description: 'Stator housing, inverter, HV cables, and rotating rotor core (+X axis).',
  },
  gearbox: {
    id: 'gearbox',
    label: 'Gearbox & Differential',
    defaultPath: 'models/gearbox-diff.glb',
    requiredNodes: [
      'GearboxHousing',
      'InputShaft',
      'CounterShaft',
      'OutputShaft',
      'Driveshaft',
      'DiffHousing',
      'DiffPinion',
      'DiffRingCarrier',
    ],
    description: '6-speed coaxial manual gearbox, synchros, Cardan driveshaft & bevel diff.',
  },
  wheel: {
    id: 'wheel',
    label: 'Wheel & Brake Pair',
    defaultPath: 'models/wheel-assembly.glb',
    requiredNodes: ['Wheel_L', 'Wheel_R', 'Caliper_L', 'Caliper_R'],
    description: 'Rotating wheels/rotors and stationary brake calipers (SI meters).',
  },
  chassis: {
    id: 'chassis',
    label: 'Rolling Chassis Rig',
    defaultPath: 'models/chassis-rig.glb',
    requiredNodes: [
      'ChassisSubframe',
      'ChassisMonocoque',
      'RearSusp_L',
      'RearSusp_R',
      'Coilover_L',
      'Coilover_R',
      'IceCoolingExhaust',
      'EvBatteryPack',
      'FrontAxleSteering',
    ],
    description: 'Spaceframe, carbon monocoque, double-wishbones, coilovers, cooling/exhaust & EV pack.',
  },
};

export const MODEL_SLOT_LIST: ModelSlotConfig[] = [
  MODEL_SLOTS.ice,
  MODEL_SLOTS.ev,
  MODEL_SLOTS.gearbox,
  MODEL_SLOTS.wheel,
  MODEL_SLOTS.chassis,
];
