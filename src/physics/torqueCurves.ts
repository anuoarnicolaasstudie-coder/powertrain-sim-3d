import type { TorqueCurvePoint } from '../types/powertrain';

/**
 * Piecewise linear interpolation over a sorted torque curve.
 * Scales the full-load torque envelope linearly by throttle in [0, 1].
 */
export function sampleTorqueNm(
  rpm: number,
  curve: readonly TorqueCurvePoint[],
  throttle: number,
): number {
  const clampedThrottle = Math.max(0, Math.min(1, throttle));
  if (curve.length === 0 || clampedThrottle === 0) {
    return 0;
  }

  const first = curve[0];
  if (rpm <= first.rpm) {
    if (first.rpm > 0 && rpm <= 0) {
      return 0;
    }
    return first.torqueNm * clampedThrottle;
  }

  const last = curve[curve.length - 1];
  if (rpm >= last.rpm) {
    return last.torqueNm * clampedThrottle;
  }

  for (let i = 0; i < curve.length - 1; i += 1) {
    const p0 = curve[i];
    const p1 = curve[i + 1];
    if (rpm >= p0.rpm && rpm <= p1.rpm) {
      const span = p1.rpm - p0.rpm;
      const ratio = span > 0 ? (rpm - p0.rpm) / span : 0;
      const baseTorque = p0.torqueNm + ratio * (p1.torqueNm - p0.torqueNm);
      return baseTorque * clampedThrottle;
    }
  }

  return last.torqueNm * clampedThrottle;
}
