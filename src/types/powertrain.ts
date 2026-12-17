export type PowertrainMode = 'ICE' | 'EV';
export type DrivetrainLayout = 'RWD' | 'FWD' | 'AWD';

export interface TorqueCurvePoint {
  rpm: number;
  torqueNm: number;
}

export interface IceGeometrySpec {
  cylinders: number;
  boreM: number;
  strokeM: number;
  conRodLengthM: number;
  compressionRatio: number;
  reciprocatingMassKg: number;
  firingOrder: number[];
  boostMaxPa?: number;
}

export interface EvElectricsSpec {
  polePairs: number;
  statorResistanceOhm: number;
  dAxisInductanceH: number;
  qAxisInductanceH: number;
  fluxLinkageWb: number;
  busVoltageV: number;
  batteryInternalResistanceOhm: number;
  batteryCapacityKwh: number;
}

export interface IceCycleTelemetry {
  displacementM3: number;
  meanPistonSpeedMs: number;
  bmepPa: number;
  fmepPa: number;
  imepPa: number;
  mechanicalEfficiency: number;
  peakCylinderPressurePa: number;
  thermalEfficiency: number;
  bsfcKgPerJ: number;
  heatRejectionW: number;
  primaryShakePeakN: number;
  secondaryShakePeakN: number;
}

export interface EvDriveTelemetry {
  idCurrentA: number;
  iqCurrentA: number;
  phaseVoltagePeakV: number;
  copperLossW: number;
  coreLossW: number;
  inverterLossW: number;
  driveEfficiency: number;
  dcCurrentA: number;
  terminalVoltageV: number;
  electricalPowerW: number;
  heatRejectionW: number;
}

export interface ThermalState {
  coreTempC: number;
  auxTempC: number;
  batterySoc: number;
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
  drivetrainLayout?: DrivetrainLayout;
  wheelbaseM?: number;
  cgHeightM?: number;
  frontWeightFraction?: number;
  tireFrictionCoeff?: number;
  engineInertiaKgM2?: number;
  wheelInertiaKgM2?: number;
  engineBrakingNm?: number;
  iceGeometry?: IceGeometrySpec;
  evElectrics?: EvElectricsSpec;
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
  brakePedal?: number;
  overrides?: SimOverrides;
}

export interface TurboState {
  enabled: boolean;
  turboOmegaRadS: number;
  turboRpm: number;
  boostPressurePa: number;
  boostMaxPa: number;
  wastegateDuty: number;
  chargeAirTempC: number;
  boostTorqueFactor: number;
}

export interface BrakeState {
  brakePedal: number;
  totalBrakeForceN: number;
  hydraulicBrakeForceN: number;
  regenBrakeForceN: number;
  regenTorqueNm: number;
  regenPowerW: number;
  hydraulicPowerW: number;
  discTempC: number;
}

export interface ChassisDynamicsState {
  frontLoadFraction: number;
  rearLoadFraction: number;
  frontNormalForceN: number;
  rearNormalForceN: number;
  pitchRad: number;
  frontCompM: number;
  rearCompM: number;
  tireSlipRatio: number;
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
  turbo: TurboState;
  brakes: BrakeState;
  chassisDynamics: ChassisDynamicsState;
}
