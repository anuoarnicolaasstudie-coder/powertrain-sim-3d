import * as THREE from 'three';

/**
 * Exploded-view offsets in engine metres (+X front, +Y up, +Z intake side). `_Section` twins follow their
 * full part; child nodes add their own offset to the parent's.
 */
const EXPLODE_OFFSETS: Readonly<Record<string, readonly [number, number, number]>> = {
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

function offsetFor(name: string): readonly [number, number, number] | null {
  if (!name.endsWith('_Section')) return EXPLODE_OFFSETS[name] ?? null;
  // Section twins are root nodes, so they inherit the offset of the full part's parent as well
  const base = name.slice(0, -'_Section'.length);
  const own = EXPLODE_OFFSETS[base];
  const parent = PARENTED[base] ? EXPLODE_OFFSETS[PARENTED[base]] : undefined;
  if (!own) return null;
  return parent ? [own[0] + parent[0], own[1] + parent[1], own[2] + parent[2]] : own;
}

/** Smoothly damps the bolt-on parts outward in Exploded mode without disturbing the crank kinematics. */
export function dampIceExplodedCovers(nodes: Record<string, THREE.Object3D>, exploded: boolean, dt: number): void {
  for (const name of Object.keys(nodes)) {
    const offset = offsetFor(name);
    if (!offset) continue;
    const node = nodes[name];
    const base = (node.userData.__basePos ??= node.position.clone()) as THREE.Vector3;
    const k = exploded ? 1 : 0;
    node.position.x = THREE.MathUtils.damp(node.position.x, base.x + offset[0] * k, 8, dt);
    node.position.y = THREE.MathUtils.damp(node.position.y, base.y + offset[1] * k, 8, dt);
    node.position.z = THREE.MathUtils.damp(node.position.z, base.z + offset[2] * k, 8, dt);
  }
}
