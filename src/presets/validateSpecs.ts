import type { EvElectricsSpec, IceGeometrySpec } from '../types/powertrain';

function isPos(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

export function validateOptionalMachineSpecs(
  obj: Record<string, unknown>,
  errors: string[],
): { iceGeometry?: IceGeometrySpec; evElectrics?: EvElectricsSpec } {
  let iceGeometry: IceGeometrySpec | undefined;
  let evElectrics: EvElectricsSpec | undefined;

  if (obj.iceGeometry !== undefined) {
    const g = obj.iceGeometry as Record<string, unknown> | null;
    if (typeof g !== 'object' || g === null || Array.isArray(g)) {
      errors.push('iceGeometry must be an object.');
    } else {
      if (!isPos(g.cylinders) || !Number.isInteger(g.cylinders)) errors.push('iceGeometry.cylinders must be a positive integer.');
      if (!isPos(g.boreM)) errors.push('iceGeometry.boreM must be > 0.');
      if (!isPos(g.strokeM)) errors.push('iceGeometry.strokeM must be > 0.');
      if (!isPos(g.conRodLengthM) || (isPos(g.strokeM) && g.conRodLengthM <= g.strokeM * 0.5)) {
        errors.push('iceGeometry.conRodLengthM must exceed crank radius (strokeM / 2).');
      }
      if (!isPos(g.compressionRatio) || g.compressionRatio <= 1) errors.push('iceGeometry.compressionRatio must be > 1.');
      if (!isPos(g.reciprocatingMassKg)) errors.push('iceGeometry.reciprocatingMassKg must be > 0.');
      if (!Array.isArray(g.firingOrder) || g.firingOrder.some((c) => !isPos(c))) {
        errors.push('iceGeometry.firingOrder must be an array of cylinder numbers.');
      }
      if (
        g.boostMaxPa !== undefined &&
        (typeof g.boostMaxPa !== 'number' || !Number.isFinite(g.boostMaxPa) || g.boostMaxPa < 0)
      ) {
        errors.push('iceGeometry.boostMaxPa must be >= 0.');
      }
      if (errors.length === 0) iceGeometry = g as unknown as IceGeometrySpec;
    }
  }

  if (obj.evElectrics !== undefined) {
    const e = obj.evElectrics as Record<string, unknown> | null;
    if (typeof e !== 'object' || e === null || Array.isArray(e)) {
      errors.push('evElectrics must be an object.');
    } else {
      for (const k of [
        'polePairs', 'statorResistanceOhm', 'dAxisInductanceH', 'qAxisInductanceH',
        'fluxLinkageWb', 'busVoltageV', 'batteryInternalResistanceOhm', 'batteryCapacityKwh',
      ]) {
        if (!isPos(e[k])) errors.push(`evElectrics.${k} must be > 0.`);
      }
      if (errors.length === 0) evElectrics = e as unknown as EvElectricsSpec;
    }
  }

  return { iceGeometry, evElectrics };
}
