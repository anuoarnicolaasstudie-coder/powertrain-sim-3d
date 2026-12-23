import * as THREE from 'three';

/** Camera position plus the orbit pivot it looks at (metres). */
export interface CameraPose {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

/** Closest the pivot may sit in front of the camera. */
export const MIN_PIVOT_M = 0.08;
/** Farthest the camera may travel from the middle of the rig before the studio fog hides it. */
export const MAX_RANGE_M = 15;
const RIG_CENTRE = new THREE.Vector3(0, 0.7, 0);

const ZOOM_PER_PIXEL = 0.0016;
/** Smallest step per wheel notch, so zooming passes through a surface instead of stalling at it. */
const MIN_ZOOM_STEP_M = 0.03;
const PASS_THROUGH_M = 0.4;

const PIXELS_PER_LINE = 33;
const PINCH_GAIN = 8;
const MAX_WHEEL_PX = 240;

const FLY_KEYS: Record<string, readonly [right: number, up: number, forward: number]> = {
  KeyW: [0, 0, 1],
  ArrowUp: [0, 0, 1],
  KeyS: [0, 0, -1],
  ArrowDown: [0, 0, -1],
  KeyD: [1, 0, 0],
  ArrowRight: [1, 0, 0],
  KeyA: [-1, 0, 0],
  ArrowLeft: [-1, 0, 0],
  KeyE: [0, 1, 0],
  KeyQ: [0, -1, 0],
};

export const isFlyKey = (code: string): boolean => code in FLY_KEYS;

const viewDirection = (pose: CameraPose) => pose.target.clone().sub(pose.position).normalize();

const inRange = (position: THREE.Vector3) => position.distanceTo(RIG_CENTRE) <= MAX_RANGE_M;

/** Wheel travel in pixels for mouse wheels, Firefox line scrolling and trackpad pinches (sent as Ctrl + wheel). */
export function wheelPixels({ deltaY, deltaMode, ctrlKey }: Pick<WheelEvent, 'deltaY' | 'deltaMode' | 'ctrlKey'>): number {
  const px = deltaY * (deltaMode === 1 ? PIXELS_PER_LINE : 1) * (ctrlKey && Math.abs(deltaY) < 50 ? PINCH_GAIN : 1);
  return THREE.MathUtils.clamp(px, -MAX_WHEEL_PX, MAX_WHEEL_PX);
}

/** Slides the pivot along the view axis to the depth of `point`. The picture itself does not change. */
export function pivotAtDepth(pose: CameraPose, point: THREE.Vector3): CameraPose {
  const direction = viewDirection(pose);
  const depth = point.clone().sub(pose.position).dot(direction);
  if (depth < MIN_PIVOT_M) return pose;
  return { position: pose.position.clone(), target: pose.position.clone().addScaledVector(direction, depth) };
}

/**
 * Moves the camera towards (negative `wheelPx`) or away from `anchor`, keeping the view direction, so
 * the anchor stays under the pointer. Returns the anchor to use next: it moves on once it is reached.
 */
export function zoomPose(pose: CameraPose, anchor: THREE.Vector3, wheelPx: number): CameraPose & { anchor: THREE.Vector3 } {
  const direction = viewDirection(pose);
  const toAnchor = anchor.clone().sub(pose.position);
  const distance = toAnchor.length();
  const ray = distance > 1e-6 ? toAnchor.divideScalar(distance) : direction.clone();
  const proportional = distance * (1 - Math.exp(wheelPx * ZOOM_PER_PIXEL));
  const minStep = (MIN_ZOOM_STEP_M * Math.abs(wheelPx)) / 100;
  const travel = Math.sign(proportional) * Math.max(Math.abs(proportional), minStep);

  const position = pose.position.clone().addScaledVector(ray, travel);
  if (travel < 0 && !inRange(position)) return { ...pose, anchor };

  const nextAnchor = distance - travel < MIN_PIVOT_M ? position.clone().addScaledVector(ray, PASS_THROUGH_M) : anchor;
  const pivotDepth = Math.max(MIN_PIVOT_M, nextAnchor.clone().sub(position).dot(direction));
  return { position, target: position.clone().addScaledVector(direction, pivotDepth), anchor: nextAnchor };
}

/** Camera displacement for the held keys, or null when they cancel out. Slower close to a part, 3x with Shift. */
export function flyStep(pose: CameraPose, keys: ReadonlySet<string>, fast: boolean, dtSec: number): THREE.Vector3 | null {
  let [right, up, forward] = [0, 0, 0];
  keys.forEach((code) => {
    const axis = FLY_KEYS[code];
    if (!axis) return;
    right += axis[0];
    up += axis[1];
    forward += axis[2];
  });

  const direction = viewDirection(pose);
  const side = direction.clone().cross(THREE.Object3D.DEFAULT_UP);
  // Looking straight up or down leaves no horizontal "right" to derive
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  const step = side
    .normalize()
    .multiplyScalar(Math.sign(right))
    .addScaledVector(THREE.Object3D.DEFAULT_UP, Math.sign(up))
    .addScaledVector(direction, Math.sign(forward));
  if (step.lengthSq() < 1e-6) return null;

  const speed = THREE.MathUtils.clamp(pose.position.distanceTo(pose.target) * 0.8, 0.35, 2.5) * (fast ? 3 : 1);
  step.normalize().multiplyScalar(speed * Math.min(dtSec, 0.1));
  const next = pose.position.clone().add(step);
  const leaving = next.distanceTo(RIG_CENTRE) > pose.position.distanceTo(RIG_CENTRE);
  return leaving && !inRange(next) ? null : step;
}

/** Glides in to look straight at `point` from the current direction. */
export function focusPose(pose: CameraPose, point: THREE.Vector3): CameraPose {
  const distance = THREE.MathUtils.clamp(pose.position.distanceTo(point) * 0.45, 0.3, 1.4);
  const position = point.clone().addScaledVector(viewDirection(pose), -distance);
  return { position, target: point.clone() };
}
