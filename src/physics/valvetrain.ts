/**
 * Pure slider-crank and flat-tappet valvetrain kinematics (SI units, radians).
 *
 * Rotation follows SAE J824: seen from the front of the engine (+X) the crankshaft turns clockwise, so a
 * crank angle `theta` is a rotation of `-theta` about +X and the crank pin sits at z = -r sin(theta).
 */

const TWO_PI = Math.PI * 2;
export const CYCLE_RAD = Math.PI * 4;

export interface CamLaw {
  /** Peak valve lift (m). */
  maxLiftM: number;
  /** Half of the lobe duration in cam radians. */
  halfDurationCamRad: number;
  /** Exponents of the lift polynomial. */
  p: number;
  q: number;
  /** Crank angle after firing TDC of the intake / exhaust lobe centre (rad). */
  intakeCentreRad: number;
  exhaustCentreRad: number;
}

export interface SliderCrankPose {
  /** Crank pin centre relative to the crank axis (m). */
  pinY: number;
  pinZ: number;
  /** Wrist pin height above the crank axis (m). */
  wristY: number;
  /** Rotation of the connecting rod about +X (rad). */
  rodAngleRad: number;
}

export type ValveKind = 'intake' | 'exhaust';

/** Wraps an angle into [-pi, pi). */
export function wrapPi(angle: number): number {
  return ((((angle + Math.PI) % TWO_PI) + TWO_PI) % TWO_PI) - Math.PI;
}

/** Crank angle since the last firing TDC of a cylinder, in [0, 4 pi). */
export function angleSinceFiring(theta: number, firingOffsetRad: number): number {
  return (((theta - firingOffsetRad) % CYCLE_RAD) + CYCLE_RAD) % CYCLE_RAD;
}

/**
 * Valve lift s(x) = L (1 + c2 x^2 + cp x^p + cq x^q), with x the cam angle from the nose over the half
 * duration. The coefficients make lift, velocity and acceleration vanish at the seat (x = 1); the CAD cam
 * lobes are ground as the envelope of the same law (`cad/ice_params.py`).
 */
export function camLift(camAngleFromNose: number, law: CamLaw): number {
  const x = Math.abs(camAngleFromNose) / law.halfDurationCamRad;
  if (x >= 1) return 0;
  const { p, q } = law;
  const c2 = (-p * q) / ((p - 2) * (q - 2));
  const cp = (2 * q) / ((p - 2) * (q - p));
  const cq = (-2 * p) / ((q - 2) * (q - p));
  return Math.max(0, law.maxLiftM * (1 + c2 * x * x + cp * x ** p + cq * x ** q));
}

/** Valve lift (m) of a cylinder at `sinceFire` crank radians after its firing TDC. */
export function valveLift(sinceFire: number, kind: ValveKind, law: CamLaw): number {
  const centre = kind === 'intake' ? law.intakeCentreRad : law.exhaustCentreRad;
  return camLift(wrapPi((sinceFire - centre) / 2), law);
}

/** Slider-crank position for one throw. `phaseRad` is the pin phase of the cylinder. */
export function sliderCrank(
  theta: number,
  phaseRad: number,
  crankRadiusM: number,
  rodLengthM: number,
): SliderCrankPose {
  const phi = theta + phaseRad;
  const pinY = crankRadiusM * Math.cos(phi);
  const pinZ = -crankRadiusM * Math.sin(phi);
  const wristY = pinY + Math.sqrt(Math.max(1e-9, rodLengthM * rodLengthM - pinZ * pinZ));
  return { pinY, pinZ, wristY, rodAngleRad: -Math.atan2(pinZ, wristY - pinY) };
}

/** One straight run or arc of a closed chain pitch line in the (y, z) plane. */
export interface ChainSegment {
  length: number;
  heading: number;
  /** Straight run start. */
  y0?: number;
  z0?: number;
  /** Arc centre, signed radius and turn angle. */
  y?: number;
  z?: number;
  r?: number;
  turn?: number;
}

export interface ChainPoint {
  y: number;
  z: number;
}

/** Point on the chain pitch line at arc length `s` (m), wrapped onto the loop. */
export function chainPoint(segments: readonly ChainSegment[], loopLengthM: number, s: number): ChainPoint {
  let rest = ((s % loopLengthM) + loopLengthM) % loopLengthM;
  for (const seg of segments) {
    if (rest <= seg.length || seg === segments[segments.length - 1]) {
      if (seg.turn === undefined) {
        return {
          y: (seg.y0 ?? 0) + rest * Math.cos(seg.heading),
          z: (seg.z0 ?? 0) + rest * Math.sin(seg.heading),
        };
      }
      const a = seg.heading + (seg.turn * rest) / seg.length;
      const r = seg.r ?? 0;
      return { y: (seg.y ?? 0) + r * Math.sin(a), z: (seg.z ?? 0) - r * Math.cos(a) };
    }
    rest -= seg.length;
  }
  return { y: 0, z: 0 };
}
