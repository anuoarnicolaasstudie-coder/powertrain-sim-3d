import { describe, expect, it } from 'vitest';
import cadMeta from '../../scene/assets/cadMetadata.json';
import {
  CYCLE_RAD,
  angleSinceFiring,
  camLift,
  chainPoint,
  sliderCrank,
  valveLift,
  wrapPi,
  type CamLaw,
  type ChainSegment,
} from '../valvetrain';

const ice = cadMeta.ice;
const law: CamLaw = ice.camLaw;
const DEG = Math.PI / 180;

describe('cam lift law', () => {
  it('peaks at the nose and closes smoothly at the seat', () => {
    expect(camLift(0, law)).toBeCloseTo(law.maxLiftM, 9);
    expect(camLift(law.halfDurationCamRad, law)).toBe(0);
    const h = 1e-4;
    const nearSeat = law.halfDurationCamRad - h;
    // Lift, velocity and acceleration all vanish at the seat, so lift is O(h^3)
    expect(camLift(nearSeat, law)).toBeLessThan(1e-9);
  });

  it('is symmetric and decreases monotonically from the nose', () => {
    let last = Infinity;
    for (let i = 0; i <= 100; i += 1) {
      const a = (law.halfDurationCamRad * i) / 100;
      const lift = camLift(a, law);
      expect(camLift(-a, law)).toBeCloseTo(lift, 12);
      expect(lift).toBeLessThanOrEqual(last + 1e-12);
      last = lift;
    }
  });

  it('gives a production-like duration at 1 mm lift', () => {
    let open = 0;
    for (let d = 0; d < 720; d += 0.25) {
      if (valveLift(d * DEG, 'intake', law) > 1e-3) open += 0.25;
    }
    expect(open).toBeGreaterThan(210);
    expect(open).toBeLessThan(250);
  });
});

describe('four-stroke timing', () => {
  it('keeps every valve shut around firing TDC and opens them in stroke order', () => {
    for (let d = -60; d <= 60; d += 5) {
      const since = angleSinceFiring(d * DEG, 0);
      expect(valveLift(since, 'intake', law)).toBe(0);
      expect(valveLift(since, 'exhaust', law)).toBe(0);
    }
    expect(valveLift(law.exhaustCentreRad, 'exhaust', law)).toBeCloseTo(law.maxLiftM, 9);
    expect(valveLift(law.intakeCentreRad, 'intake', law)).toBeCloseTo(law.maxLiftM, 9);
    expect(law.exhaustCentreRad).toBeLessThan(law.intakeCentreRad);
  });

  it('never lets the piston crown reach an open valve', () => {
    const { crankRadiusM: r, rodLengthM: l, compressionHeightM, deckY_M, valveSeatY_M, valveAngleRad } = ice;
    const seatHeight = valveSeatY_M - deckY_M;
    const reliefM = 3.4e-3;
    for (let d = 0; d < 720; d += 1) {
      const crown = sliderCrank(d * DEG, 0, r, l).wristY + compressionHeightM - deckY_M;
      for (const kind of ['intake', 'exhaust'] as const) {
        const drop = valveLift(d * DEG, kind, law) * Math.cos(valveAngleRad);
        const lowEdge = seatHeight - drop - 0.0165 * Math.sin(valveAngleRad) - 1.6e-3;
        expect(lowEdge - (crown - reliefM)).toBeGreaterThan(5e-4);
      }
    }
  });

  it('fires the cylinders 180 crank degrees apart in 1-3-4-2 order', () => {
    const order = ice.firingOffsetsRad
      .map((offset, index) => ({ offset, cyl: index + 1 }))
      .sort((a, b) => a.offset - b.offset);
    expect(order.map((o) => o.cyl)).toEqual([1, 3, 4, 2]);
    order.forEach((o, i) => expect(o.offset).toBeCloseTo((i * CYCLE_RAD) / 4, 5));
  });
});

describe('slider crank', () => {
  it('keeps the rod length constant and turns clockwise seen from the front', () => {
    for (let d = 0; d < 360; d += 15) {
      const p = sliderCrank(d * DEG, 0, ice.crankRadiusM, ice.rodLengthM);
      expect(Math.hypot(p.wristY - p.pinY, p.pinZ)).toBeCloseTo(ice.rodLengthM, 9);
      expect(p.pinY + ice.rodLengthM * Math.cos(p.rodAngleRad)).toBeCloseTo(p.wristY, 9);
      expect(p.pinZ + ice.rodLengthM * Math.sin(p.rodAngleRad)).toBeCloseTo(0, 9);
    }
    expect(sliderCrank(90 * DEG, 0, 0.043, 0.144).pinZ).toBeCloseTo(-0.043, 9);
  });
});

describe('timing chain loop', () => {
  const chain = ice.timingChain;
  const segments = chain.segments as ChainSegment[];
  const loop = segments.reduce((sum, seg) => sum + seg.length, 0);

  it('closes on a whole number of links', () => {
    expect(loop / chain.pitchM).toBeCloseTo(chain.links, 2);
  });

  it('is continuous, including the wrap from the last link to the first', () => {
    const step = loop / 2000;
    let prev = chainPoint(segments, loop, 0);
    for (let i = 1; i <= 2000; i += 1) {
      const next = chainPoint(segments, loop, i * step);
      expect(Math.hypot(next.y - prev.y, next.z - prev.z)).toBeLessThan(step * 1.02);
      prev = next;
    }
  });
});

describe('wrapPi', () => {
  it('wraps into [-pi, pi)', () => {
    expect(wrapPi(3 * Math.PI)).toBeCloseTo(-Math.PI, 12);
    expect(wrapPi(0.4 - 8 * Math.PI)).toBeCloseTo(0.4, 12);
  });
});
