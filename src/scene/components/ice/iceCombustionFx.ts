import * as THREE from 'three';

const COL_INTAKE = new THREE.Color('#38bdf8');
const EM_INTAKE = new THREE.Color('#0284c7');
const COL_COMP = new THREE.Color('#fbbf24');
const EM_COMP = new THREE.Color('#d97706');
const COL_IGNITION_PEAK = new THREE.Color('#fff7ed');
const COL_POWER = new THREE.Color('#fb923c');
const EM_POWER = new THREE.Color('#f97316');
const COL_EXHAUST = new THREE.Color('#dc2626');
const EM_EXHAUST = new THREE.Color('#991b1b');

/**
 * Updates 4-stroke cylinder-bore gas/flame material synchronously with crank phase:
 * Intake blue -> Compression amber -> Power ignition orange-white -> Exhaust deep red.
 */
export function updateFourStrokeGlow(
  mat: THREE.MeshStandardMaterial | null | undefined,
  sinceFire: number,
  firingActive: boolean,
  loadNorm: number,
): void {
  if (!mat) return;
  const PI = Math.PI;
  const loadGain = 0.72 + 0.75 * THREE.MathUtils.clamp(loadNorm, 0, 1);

  if (firingActive && sinceFire < 0.95) {
    const t = sinceFire / 0.95;
    const pulse = Math.sin(t * PI);
    const whiteMix = Math.max(0, 1 - t * 2.0);
    mat.color.copy(COL_POWER).lerp(COL_IGNITION_PEAK, whiteMix * 0.9);
    mat.emissive.copy(EM_POWER).lerp(COL_IGNITION_PEAK, whiteMix * 0.7);
    mat.opacity = Math.min(0.96, pulse * (0.82 + 0.14 * loadNorm));
    mat.emissiveIntensity = pulse * 4.8 * loadGain;
    return;
  }

  if (sinceFire >= 0.95 && sinceFire < PI) {
    const t = (sinceFire - 0.95) / (PI - 0.95);
    mat.color.copy(COL_POWER).lerp(COL_EXHAUST, t);
    mat.emissive.copy(EM_POWER).lerp(EM_EXHAUST, t);
    mat.opacity = (1 - t * 0.45) * 0.5 * loadGain;
    mat.emissiveIntensity = (1 - t * 0.4) * 1.65 * loadGain;
    return;
  }

  if (sinceFire >= PI && sinceFire < PI * 2) {
    const p = Math.sin(sinceFire - PI);
    mat.color.copy(COL_EXHAUST);
    mat.emissive.copy(EM_EXHAUST);
    mat.opacity = p * 0.48;
    mat.emissiveIntensity = p * 1.45 * loadGain;
    return;
  }

  if (sinceFire >= PI * 2 && sinceFire < PI * 3) {
    const p = Math.sin(sinceFire - PI * 2);
    mat.color.copy(COL_INTAKE);
    mat.emissive.copy(EM_INTAKE);
    mat.opacity = p * 0.46;
    mat.emissiveIntensity = p * 1.35;
    return;
  }

  const compProgress = (sinceFire - PI * 3) / PI;
  const ramp = compProgress * compProgress;
  mat.color.copy(COL_INTAKE).lerp(COL_COMP, Math.min(1, compProgress * 1.4));
  mat.emissive.copy(EM_COMP);
  mat.opacity = 0.14 + ramp * 0.48;
  mat.emissiveIntensity = 0.25 + ramp * 1.85 * loadGain;
}

const EXPLODE_OFFSETS: ReadonlyArray<[string, number, number, number]> = [
  ['ValveCover', 0, 0.085, 0],
  ['IgnitionCoils', 0, 0.115, 0],
  ['OilPan', 0, -0.075, 0],
  ['IntakeManifold', 0, 0.015, 0.085],
  ['FuelSystem', 0, 0.025, 0.06],
  ['ExhaustHeader', 0, -0.01, -0.085],
];

/**
 * Smoothly damps outer ICE covers outward in Exploded mode without disturbing crank/piston kinematics.
 */
export function dampIceExplodedCovers(
  nodes: Record<string, THREE.Object3D>,
  exploded: boolean,
  dt: number,
): void {
  for (const [name, dx, dy, dz] of EXPLODE_OFFSETS) {
    const node = nodes[name];
    if (!node) continue;
    if (node.userData.__basePos === undefined) {
      node.userData.__basePos = node.position.clone();
    }
    const base = node.userData.__basePos as THREE.Vector3;
    const scale = exploded ? 1 : 0;
    node.position.x = THREE.MathUtils.damp(node.position.x, base.x + dx * scale, 8, dt);
    node.position.y = THREE.MathUtils.damp(node.position.y, base.y + dy * scale, 8, dt);
    node.position.z = THREE.MathUtils.damp(node.position.z, base.z + dz * scale, 8, dt);
  }
}
