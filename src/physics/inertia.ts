/**
 * Computes equivalent translational mass (m_eq) accounting for rotational inertia
 * of the 4 wheels/rotors (I_w) and the engine/motor + flywheel (I_e) reflected
 * through the total gear ratio (i_tot) and driveline efficiency (eta_t).
 *
 *   m_eq = m + (I_w / r_w^2) + (I_e * i_tot^2 * eta_t) / r_w^2
 */
export function computeEquivalentMassKg(
  massKg: number,
  wheelRadiusM: number,
  totalRatio: number,
  drivelineEfficiency: number,
  wheelInertiaKgM2: number,
  engineInertiaKgM2: number,
): number {
  const r2 = wheelRadiusM * wheelRadiusM;
  if (r2 <= 0) return massKg;
  const wheelTerm = Math.max(0, wheelInertiaKgM2) / r2;
  const engineTerm =
    (Math.max(0, engineInertiaKgM2) * totalRatio * totalRatio * drivelineEfficiency) / r2;
  return massKg + wheelTerm + engineTerm;
}
