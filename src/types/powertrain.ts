export type PowertrainMode = 'ICE' | 'EV';
export type DrivetrainLayout = 'RWD' | 'FWD' | 'AWD';

export interface TorqueCurvePoint {
  rpm: number;
  torqueNm: number;
}

export interface VehiclePreset {
  id: string;
  name: string;
  sourceCitation: string;
  notes: string;
  mode: PowertrainMode;
  massKg: number;
  wheelRadiusM: number;
  dragCoeff: number;
  frontalAreaM2: number;
  rollingResistanceCoeff: number;
  drivelineEfficiency: number;
  finalDriveRatio: number;
  gearRatios: number[];
  idleRpm: number;
  redlineRpm: number;
  torqueCurve: TorqueCurvePoint[];
  // Optional textbook longitudinal dynamics parameters (backwards-compatible)
  drivetrainLayout?: DrivetrainLayout;
  wheelbaseM?: number;
  cgHeightM?: number;
  frontWeightFraction?: number;
  tireFrictionCoeff?: number;
  engineInertiaKgM2?: number;
  wheelInertiaKgM2?: number;
  engineBrakingNm?: number;
}

export interface SimOverrides {
  massKg?: number;
  finalDriveRatio?: number;
  dragCoeff?: number;
  frontalAreaM2?: number;
  tireFrictionCoeff?: number;
}

export interface SimInputs {
  throttle: number;
  gearIndex: number;
  roadGradeRad: number;
  overrides?: SimOverrides;
}

export interface ForceBreakdown {
  tractiveForceN: number;
  rollingResistanceN: number;
  aeroDragN: number;
  gradeForceN: number;
  totalResistanceN: number;
  netForceN: number;
}

export interface SimState {
  speedMs: number;
  accelerationMs2: number;
  equivalentMassKg: number;
  engineRpm: number;
  engineOmegaRadS: number;
  engineTorqueNm: number;
  engineBrakingTorqueNm: number;
  enginePowerW: number;
  gearIndex: number;
  gearRatio: number;
  finalDriveRatio: number;
  totalRatio: number;
  wheelOmegaRadS: number;
  wheelTorqueNm: number;
  maxTractiveForceN: number;
  tractionLimited: boolean;
  revLimited: boolean;
  clutchSlipping: boolean;
  forces: ForceBreakdown;
}
