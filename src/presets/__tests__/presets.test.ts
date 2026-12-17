import { describe, expect, it } from 'vitest';
import { BUILT_IN_PRESETS, validatePreset } from '../index';

const icePreset = BUILT_IN_PRESETS.find((p) => p.id === 'ice-2l-na')!;

describe('preset schema validation', () => {
  it('accepts all 4 built-in presets including track coupe and 300 kW EV', () => {
    expect(BUILT_IN_PRESETS.map((p) => p.id)).toEqual([
      'ice-2l-na',
      'ice-2l-turbo',
      'ev-150kw',
      'ev-300kw-track',
    ]);
    for (const p of BUILT_IN_PRESETS) {
      expect(validatePreset(p).ok).toBe(true);
    }

    const turbo = BUILT_IN_PRESETS.find((p) => p.id === 'ice-2l-turbo')!;
    const trackEv = BUILT_IN_PRESETS.find((p) => p.id === 'ev-300kw-track')!;
    expect(turbo.massKg).toBeLessThan(icePreset.massKg);
    expect(turbo.gearRatios).toHaveLength(6);
    expect(Math.max(...turbo.torqueCurve.map((pt) => pt.torqueNm))).toBeCloseTo(380, 0);
    expect(trackEv.drivetrainLayout).toBe('AWD');
    expect(trackEv.gearRatios).toHaveLength(1);
    expect(Math.max(...trackEv.torqueCurve.map((pt) => pt.torqueNm))).toBeCloseTo(520, 0);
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
