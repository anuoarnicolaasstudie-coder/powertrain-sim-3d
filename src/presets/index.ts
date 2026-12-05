import icePresetRaw from './ice-2l-na.json';
import evPresetRaw from './ev-150kw.json';
import type { PowertrainMode, TorqueCurvePoint, VehiclePreset } from '../types/powertrain';

const STORAGE_KEY = 'powertrain-sim-3d:custom-presets:v1';

export const BUILT_IN_PRESETS: VehiclePreset[] = [
  icePresetRaw as VehiclePreset,
  evPresetRaw as VehiclePreset,
];

export type PresetValidationResult =
  | { ok: true; preset: VehiclePreset }
  | { ok: false; errors: string[] };

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

export function validatePreset(raw: unknown): PresetValidationResult {
  const errors: string[] = [];
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, errors: ['Preset JSON must be an object.'] };
  }

  const obj = raw as Record<string, unknown>;

  if (!isNonEmptyString(obj.id)) errors.push('id must be a non-empty string.');
  if (!isNonEmptyString(obj.name)) errors.push('name must be a non-empty string.');
  if (typeof obj.sourceCitation !== 'string') {
    errors.push('sourceCitation must be a string.');
  }
  if (typeof obj.notes !== 'string') {
    errors.push('notes must be a string.');
  }
  if (obj.mode !== 'ICE' && obj.mode !== 'EV') {
    errors.push("mode must be 'ICE' or 'EV'.");
  }

  if (!isFiniteNumber(obj.massKg) || obj.massKg <= 0) {
    errors.push('massKg must be a finite number > 0.');
  }
  if (!isFiniteNumber(obj.wheelRadiusM) || obj.wheelRadiusM <= 0) {
    errors.push('wheelRadiusM must be a finite number > 0.');
  }
  if (!isFiniteNumber(obj.dragCoeff) || obj.dragCoeff < 0) {
    errors.push('dragCoeff must be a finite number >= 0.');
  }
  if (!isFiniteNumber(obj.frontalAreaM2) || obj.frontalAreaM2 <= 0) {
    errors.push('frontalAreaM2 must be a finite number > 0.');
  }
  if (!isFiniteNumber(obj.rollingResistanceCoeff) || obj.rollingResistanceCoeff < 0) {
    errors.push('rollingResistanceCoeff must be a finite number >= 0.');
  }
  if (
    !isFiniteNumber(obj.drivelineEfficiency) ||
    obj.drivelineEfficiency <= 0 ||
    obj.drivelineEfficiency > 1
  ) {
    errors.push('drivelineEfficiency must be in (0, 1].');
  }
  if (!isFiniteNumber(obj.finalDriveRatio) || obj.finalDriveRatio <= 0) {
    errors.push('finalDriveRatio must be a finite number > 0.');
  }

  if (!Array.isArray(obj.gearRatios) || obj.gearRatios.length === 0) {
    errors.push('gearRatios must be a non-empty array of positive numbers.');
  } else if (obj.gearRatios.some((g) => !isFiniteNumber(g) || g <= 0)) {
    errors.push('every gearRatio must be a finite number > 0.');
  }

  if (!isFiniteNumber(obj.idleRpm) || obj.idleRpm < 0) {
    errors.push('idleRpm must be a finite number >= 0.');
  }
  if (!isFiniteNumber(obj.redlineRpm) || obj.redlineRpm <= 0) {
    errors.push('redlineRpm must be a finite number > 0.');
  }
  if (
    isFiniteNumber(obj.idleRpm) &&
    isFiniteNumber(obj.redlineRpm) &&
    obj.idleRpm >= obj.redlineRpm
  ) {
    errors.push('idleRpm must be strictly less than redlineRpm.');
  }

  const curve: TorqueCurvePoint[] = [];
  if (!Array.isArray(obj.torqueCurve) || obj.torqueCurve.length < 2) {
    errors.push('torqueCurve must have at least 2 points.');
  } else {
    let prevRpm = -Infinity;
    for (let i = 0; i < obj.torqueCurve.length; i += 1) {
      const pt = obj.torqueCurve[i] as Record<string, unknown> | null;
      if (typeof pt !== 'object' || pt === null) {
        errors.push(`torqueCurve[${i}] must be an object.`);
        continue;
      }
      if (!isFiniteNumber(pt.rpm) || pt.rpm < 0) {
        errors.push(`torqueCurve[${i}].rpm must be >= 0.`);
        continue;
      }
      if (pt.rpm <= prevRpm) {
        errors.push(`torqueCurve[${i}].rpm must be strictly increasing.`);
        continue;
      }
      if (!isFiniteNumber(pt.torqueNm) || pt.torqueNm < 0) {
        errors.push(`torqueCurve[${i}].torqueNm must be >= 0.`);
        continue;
      }
      prevRpm = pt.rpm;
      curve.push({ rpm: pt.rpm, torqueNm: pt.torqueNm });
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    preset: {
      id: (obj.id as string).trim(),
      name: (obj.name as string).trim(),
      sourceCitation: obj.sourceCitation as string,
      notes: obj.notes as string,
      mode: obj.mode as PowertrainMode,
      massKg: obj.massKg as number,
      wheelRadiusM: obj.wheelRadiusM as number,
      dragCoeff: obj.dragCoeff as number,
      frontalAreaM2: obj.frontalAreaM2 as number,
      rollingResistanceCoeff: obj.rollingResistanceCoeff as number,
      drivelineEfficiency: obj.drivelineEfficiency as number,
      finalDriveRatio: obj.finalDriveRatio as number,
      gearRatios: [...(obj.gearRatios as number[])],
      idleRpm: obj.idleRpm as number,
      redlineRpm: obj.redlineRpm as number,
      torqueCurve: curve,
    },
  };
}

export function loadCustomPresets(): VehiclePreset[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const valid: VehiclePreset[] = [];
    for (const item of parsed) {
      const res = validatePreset(item);
      if (res.ok) valid.push(res.preset);
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveCustomPresets(presets: VehiclePreset[]): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // Ignore quota or storage restriction errors cleanly
  }
}
