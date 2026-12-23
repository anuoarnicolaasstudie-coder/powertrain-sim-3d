import { describe, expect, it } from 'vitest';
import cadMeta from '../assets/cadMetadata.json';
import { resolveInspectablePartName } from '../inspector/partCatalog';

describe('CAD metadata', () => {
  const { gearbox, ice, ev } = cadMeta;

  it('keeps every constant-mesh gear pair on the common centre distance and at its preset ratio', () => {
    for (const g of gearbox.gears) {
      expect(g.rMainMm + g.rCounterMm).toBeCloseTo(gearbox.centerDistMm, 2);
      // Equal pitch-line speed: radii are in the ratio of the tooth counts
      expect(g.rMainMm / g.rCounterMm).toBeCloseTo(g.zMain / g.zCounter, 3);
      const ratio = (gearbox.primaryRatio * g.zMain) / g.zCounter;
      expect(ratio).toBeCloseTo(g.effectiveRatio, 3);
      expect(Math.abs(ratio / g.targetRatio - 1)).toBeLessThan(0.015);
    }
  });

  it('describes a buildable 48-slot, 8-pole, three-phase machine', () => {
    expect(ev.statorBoreMm - ev.rotorOdMm).toBeCloseTo(2 * ev.airGapMm, 6);
    expect(ev.slotCount / (ev.poleCount * 3)).toBe(2);
    expect(ev.rotorOdMm).toBeLessThan(ev.statorOdMm);
  });

  it('gives a 2.0 litre inline-4 that fits its deck height', () => {
    const displacement = (Math.PI / 4) * ice.boreM ** 2 * ice.strokeM * 4;
    expect(displacement * 1e6).toBeCloseTo(1998, 0);
    const crownAtTdc = ice.crankRadiusM + ice.rodLengthM + ice.compressionHeightM;
    expect(crownAtTdc).toBeLessThanOrEqual(ice.deckY_M + 1e-9);
  });

  it('defines a non-empty box for every museum section', () => {
    for (const sections of [ice.sections, gearbox.sections, ev.sections]) {
      for (const [name, box] of Object.entries(sections)) {
        expect(box, name).toHaveLength(6);
        for (let axis = 0; axis < 3; axis += 1) expect(box[axis], name).toBeLessThan(box[axis + 3]);
      }
    }
  });
});

describe('part inspector', () => {
  it('reports a section twin as the part it belongs to', () => {
    expect(resolveInspectablePartName({ name: 'Block_Section' })).toBe('Block');
  });

  it('resolves primitive meshes through their owning CAD node', () => {
    expect(resolveInspectablePartName({ name: 'x_geo_1', parent: { name: 'PulleyAlternator' } })).toBe('PulleyAlternator');
    expect(resolveInspectablePartName({ name: 'unknown' })).toBeNull();
  });
});
