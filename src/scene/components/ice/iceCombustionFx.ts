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

const CYLINDER_PHASES = [0, Math.PI, Math.PI, 0];
const FIRING_OFFSETS = [0, 3 * Math.PI, Math.PI, 2 * Math.PI];

export function applyValveLift(
  node: THREE.Object3D | undefined,
  lift: number,
  cosVA: number,
  sinVA: number,
  zDir: number,
  fallbackY: number,
  fallbackZ: number,
): void {
  if (!node) return;
  if (node.userData.__baseY === undefined) {
    node.userData.__baseY = node.position.y || fallbackY;
    node.userData.__baseZ = node.position.z || zDir * fallbackZ;
  }
  node.position.y = (node.userData.__baseY as number) - lift * cosVA;
  node.position.z = (node.userData.__baseZ as number) - zDir * lift * sinVA;
}

export interface IceKinematicsSpec {
  crankRadiusM: number;
  rodLengthM: number;
  valveAngleRad: number;
  maxValveLiftM: number;
  valveSeatY_M: number;
  valveSeatZ_M: number;
}

export function updateIceSliderCrankAndValves(
  nodes: Record<string, THREE.Object3D>,
  gasMats: (THREE.MeshStandardMaterial | null)[],
  theta: number,
  throttle: number,
  firingActive: boolean,
  loadNorm: number,
  spec: IceKinematicsSpec,
): void {
  const crank = nodes.Crankshaft;
  if (crank) crank.rotation.x = theta;
  const flywheel = nodes.Flywheel;
  if (flywheel && flywheel.parent !== crank) flywheel.rotation.x = theta;
  if (nodes.IntakeCam) nodes.IntakeCam.rotation.x = theta * 0.5;
  if (nodes.ExhaustCam) nodes.ExhaustCam.rotation.x = theta * 0.5;
  if (nodes.ThrottlePlate) nodes.ThrottlePlate.rotation.y = -(0.12 + throttle * 1.38);

  const cycle720 = theta % (Math.PI * 4);
  const cosVA = Math.cos(spec.valveAngleRad);
  const sinVA = Math.sin(spec.valveAngleRad);

  for (let i = 0; i < 4; i += 1) {
    const phi = theta + CYLINDER_PHASES[i];
    const pinY = spec.crankRadiusM * Math.cos(phi);
    const pinZ = spec.crankRadiusM * Math.sin(phi);
    const pistonY = pinY + Math.sqrt(Math.max(1e-5, spec.rodLengthM * spec.rodLengthM - pinZ * pinZ));

    const piston = nodes[`Piston_${i + 1}`];
    if (piston) piston.position.y = pistonY;

    const rod = nodes[`ConRod_${i + 1}`];
    if (rod) {
      rod.position.y = (pinY + pistonY) * 0.5;
      rod.position.z = pinZ * 0.5;
      rod.rotation.x = -Math.atan2(pinZ, pistonY - pinY);
    }

    const sinceFire = (cycle720 - FIRING_OFFSETS[i] + Math.PI * 4) % (Math.PI * 4);
    const inLift =
      sinceFire >= Math.PI * 2 && sinceFire <= Math.PI * 3
        ? spec.maxValveLiftM * Math.sin(sinceFire - Math.PI * 2)
        : 0;
    const exLift =
      sinceFire >= Math.PI && sinceFire <= Math.PI * 2
        ? spec.maxValveLiftM * Math.sin(sinceFire - Math.PI)
        : 0;

    applyValveLift(nodes[`Valve_In_${i + 1}`], inLift, cosVA, sinVA, 1, spec.valveSeatY_M, spec.valveSeatZ_M);
    applyValveLift(nodes[`Valve_I${i * 2 + 1}`], inLift, cosVA, sinVA, 1, spec.valveSeatY_M, spec.valveSeatZ_M);
    applyValveLift(nodes[`Valve_I${i * 2 + 2}`], inLift, cosVA, sinVA, 1, spec.valveSeatY_M, spec.valveSeatZ_M);
    applyValveLift(nodes[`Valve_Ex_${i + 1}`], exLift, cosVA, sinVA, -1, spec.valveSeatY_M, spec.valveSeatZ_M);
    applyValveLift(nodes[`Valve_E${i * 2 + 1}`], exLift, cosVA, sinVA, -1, spec.valveSeatY_M, spec.valveSeatZ_M);
    applyValveLift(nodes[`Valve_E${i * 2 + 2}`], exLift, cosVA, sinVA, -1, spec.valveSeatY_M, spec.valveSeatZ_M);

    updateFourStrokeGlow(gasMats[i], sinceFire, firingActive, loadNorm);
  }
}
