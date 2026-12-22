import type { Object3D } from 'three';
import { dampExplodedParts, type ExplodeOffsets } from '../../cutaway/explodeParts';

/**
 * Exploded-view offsets in engine metres (+X front, +Y up, +Z intake side). `_Section` twins follow their
 * full part; child nodes add their own offset to the parent's.
 */
const EXPLODE_OFFSETS: ExplodeOffsets = {
  ValveCover: [0, 0.115, 0],
  OilFillerCap: [0, 0.035, 0],
  IgnitionCoils: [0, 0.23, 0],
  SparkPlugs: [0, 0.16, 0],
  CamCaps: [0, 0.045, 0],
  OilPan: [0, -0.075, 0],
  SumpDrainPlug: [0.02, -0.01, 0],
  TimingCover: [0.085, 0, 0],
  Accessories: [0.17, 0, 0],
  StarterMotorUnit: [-0.17, 0, 0.09],
  OilFilter: [-0.17, 0, 0.06],
  OilDipstick: [-0.17, 0.05, -0.03],
  IntakeManifold: [0, 0.03, 0.11],
  ThrottlePlate: [0, 0.03, 0.11],
  FuelSystem: [0, 0.075, 0.045],
  ExhaustHeader: [0, -0.01, -0.1],
  TurboManifold: [0, 0, -0.055],
  TurboHousing: [0, 0, -0.13],
  TurboCompressor: [0.05, 0, 0],
  TurboWheel: [0.025, 0, -0.13],
};

const PARENTED: Readonly<Record<string, string>> = { TurboCompressor: 'TurboHousing' };

/** Smoothly damps the bolt-on parts outward in Exploded mode without disturbing the crank kinematics. */
export function dampIceExplodedCovers(nodes: Record<string, Object3D>, exploded: boolean, dt: number): void {
  dampExplodedParts(nodes, EXPLODE_OFFSETS, exploded, dt, PARENTED);
}
