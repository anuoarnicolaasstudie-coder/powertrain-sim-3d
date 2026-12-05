import { describe, expect, it } from 'vitest';
import { BUILT_IN_PRESETS, validatePreset } from '../index';

const icePreset = BUILT_IN_PRESETS.find((p) => p.id === 'ice-2l-na')!;

describe('preset schema validation', () => {
  it('accepts all built-in presets', () => {
    for (const p of BUILT_IN_PRESETS) {
      expect(validatePreset(p).ok).toBe(true);
    }
  });

  it('rejects invalid mass, unsorted torque curves, and invalid modes', () => {
    expect(validatePreset({ ...icePreset, massKg: -500 }).ok).toBe(false);
    expect(
      validatePreset({
        ...icePreset,
        torqueCurve: [
          { rpm: 2000, torqueNm: 150 },
          { rpm: 1000, torqueNm: 120 },
        ],
      }).ok,
    ).toBe(false);
    expect(validatePreset({ ...icePreset, mode: 'HYBRID' }).ok).toBe(false);
    expect(validatePreset({ ...icePreset, gearRatios: [] }).ok).toBe(false);
  });
});
