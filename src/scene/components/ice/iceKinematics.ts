import * as THREE from 'three';
import {
  angleSinceFiring,
  sliderCrank,
  valveLift,
  type CamLaw,
  type ValveKind,
} from '../../../physics/valvetrain';
import { updateFourStrokeGlow } from './iceCombustionFx';

export interface IceKinematicsSpec {
  crankRadiusM: number;
  rodLengthM: number;
  compressionHeightM: number;
  valveAngleRad: number;
  valveSeatY_M: number;
  valveSeatZ_M: number;
  valveSpringLengthM: number;
  crankPhasesRad: readonly number[];
  firingOffsetsRad: readonly number[];
  camLaw: CamLaw;
  pulleyRatios: Readonly<Record<string, number>>;
}

export type NodeMap = Record<string, THREE.Object3D>;

const CHAMBER_ROOF_Y = 0.2335;
const X_AXIS = new THREE.Vector3(1, 0, 0);
const tilt = new THREE.Matrix4();
const untilt = new THREE.Matrix4();
const squash = new THREE.Matrix4();

/** Moves a valve (stem, retainer and bucket) along its inclined axis; `side` is +1 intake, -1 exhaust. */
function applyValveLift(node: THREE.Object3D | undefined, lift: number, side: 1 | -1, spec: IceKinematicsSpec): void {
  if (!node) return;
  const base = (node.userData.__seat ??= node.position.clone()) as THREE.Vector3;
  if (base.y === 0) base.set(base.x, spec.valveSeatY_M, side * spec.valveSeatZ_M);
  node.position.y = base.y - lift * Math.cos(spec.valveAngleRad);
  node.position.z = base.z - side * lift * Math.sin(spec.valveAngleRad);
}

/** Compresses a valve spring toward its fixed head-side seat (the node pivot) along the tilted axis. */
function applySpringCompression(node: THREE.Object3D | undefined, lift: number, side: 1 | -1, spec: IceKinematicsSpec): void {
  if (!node) return;
  const angle = side * spec.valveAngleRad;
  tilt.makeRotationAxis(X_AXIS, angle);
  untilt.makeRotationAxis(X_AXIS, -angle);
  squash.makeScale(1, 1 - lift / spec.valveSpringLengthM, 1);
  node.matrixAutoUpdate = false;
  node.matrix.copy(tilt).multiply(squash).multiply(untilt).setPosition(node.position);
}

function updateGasColumn(mesh: THREE.Mesh | null, wristY: number, spec: IceKinematicsSpec): void {
  if (!mesh) return;
  const crown = wristY + spec.compressionHeightM + 0.0004;
  const height = Math.max(0.004, CHAMBER_ROOF_Y - crown);
  mesh.scale.y = height;
  mesh.position.y = crown + height / 2;
}

/**
 * Poses the complete crank and valve train for crank angle `theta` (rad). The crank turns clockwise seen
 * from the front (SAE J824), i.e. by -theta about +X; cams run at half speed, pulleys at their belt ratio.
 */
export function updateIceKinematics(
  nodes: NodeMap,
  gas: ReadonlyArray<THREE.Mesh | null>,
  theta: number,
  throttle: number,
  firingActive: boolean,
  loadNorm: number,
  spec: IceKinematicsSpec,
): void {
  const crank = nodes.Crankshaft;
  if (crank) crank.rotation.x = -theta;
  if (nodes.Flywheel && nodes.Flywheel.parent !== crank) nodes.Flywheel.rotation.x = -theta;
  if (nodes.IntakeCam) nodes.IntakeCam.rotation.x = -theta / 2;
  if (nodes.ExhaustCam) nodes.ExhaustCam.rotation.x = -theta / 2;
  if (nodes.ThrottlePlate) nodes.ThrottlePlate.rotation.y = -(0.12 + throttle * 1.38);
  for (const [name, ratio] of Object.entries(spec.pulleyRatios)) {
    if (nodes[name]) nodes[name].rotation.x = -theta * ratio;
  }

  for (let i = 0; i < 4; i += 1) {
    const pose = sliderCrank(theta, spec.crankPhasesRad[i], spec.crankRadiusM, spec.rodLengthM);
    const piston = nodes[`Piston_${i + 1}`];
    if (piston) piston.position.y = pose.wristY;
    const rod = nodes[`ConRod_${i + 1}`];
    if (rod) {
      rod.position.y = (pose.pinY + pose.wristY) * 0.5;
      rod.position.z = pose.pinZ * 0.5;
      rod.rotation.x = pose.rodAngleRad;
    }

    const sinceFire = angleSinceFiring(theta, spec.firingOffsetsRad[i]);
    const pairs: ReadonlyArray<[ValveKind, string, string, 1 | -1]> = [
      ['intake', 'I', 'In', 1],
      ['exhaust', 'E', 'Ex', -1],
    ];
    for (const [kind, tag, legacy, side] of pairs) {
      const lift = valveLift(sinceFire, kind, spec.camLaw);
      applyValveLift(nodes[`Valve_${legacy}_${i + 1}`], lift, side, spec);
      for (const num of [i * 2 + 1, i * 2 + 2]) {
        applyValveLift(nodes[`Valve_${tag}${num}`], lift, side, spec);
        applySpringCompression(nodes[`ValveSpring_${tag}${num}`], lift, side, spec);
      }
    }

    updateGasColumn(gas[i], pose.wristY, spec);
    updateFourStrokeGlow(gas[i]?.material as THREE.MeshStandardMaterial | undefined, sinceFire, firingActive, loadNorm);
  }
}
