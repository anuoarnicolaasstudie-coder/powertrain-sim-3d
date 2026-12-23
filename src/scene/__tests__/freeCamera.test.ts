import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import {
  flyStep, focusPose, MAX_RANGE_M, MIN_PIVOT_M, pivotAtDepth, wheelPixels, zoomPose, type CameraPose,
} from '../camera/freeCamera';

const pose = (): CameraPose => ({ position: new Vector3(3.35, 1.85, 2.25), target: new Vector3(1.75, 0.96, 0) });
const direction = (p: CameraPose) => p.target.clone().sub(p.position).normalize();
const closeTo = (a: Vector3, b: Vector3, tolerance = 1e-9) => expect(a.distanceTo(b)).toBeLessThan(tolerance);

/** Where a world point lands on screen (normalised device coordinates). */
function project(p: CameraPose, point: Vector3): Vector3 {
  const camera = new PerspectiveCamera(40, 1.5, 0.03, 60);
  camera.position.copy(p.position);
  camera.lookAt(p.target);
  camera.updateMatrixWorld();
  return point.clone().project(camera).setZ(0);
}

describe('free camera', () => {
  it('moves the pivot to the grabbed depth without changing the picture', () => {
    const start = pose();
    const grabbed = new Vector3(2.0, 1.4, 0.3);
    const next = pivotAtDepth(start, grabbed);
    closeTo(next.position, start.position);
    closeTo(direction(next), direction(start));
    expect(grabbed.clone().sub(next.target).dot(direction(next))).toBeCloseTo(0, 9);
    expect(pivotAtDepth(start, start.position.clone().add(new Vector3(1, 1, 1)))).toEqual(start);
  });

  it('zooms towards the pointer: the anchor stays put on screen in both directions', () => {
    const start = pose();
    const anchor = new Vector3(2.1, 1.3, 0.4);
    const before = project(start, anchor);
    for (const wheelPx of [-100, 100]) {
      const next = zoomPose(start, anchor, wheelPx);
      closeTo(project(next, anchor), before, 1e-6);
      closeTo(direction(next), direction(start));
      expect(Math.sign(next.position.distanceTo(anchor) - start.position.distanceTo(anchor))).toBe(Math.sign(wheelPx));
    }
  });

  it('keeps moving forward through a surface instead of stalling in front of it', () => {
    const start = pose();
    let anchor = new Vector3(1.75, 0.96, 0);
    const limit = start.position.distanceTo(anchor);
    let current: CameraPose = start;
    let shortestStep = Infinity;
    for (let i = 0; i < 80; i += 1) {
      const next = zoomPose(current, anchor, -100);
      shortestStep = Math.min(shortestStep, next.position.distanceTo(current.position));
      expect(next.position.distanceTo(next.target)).toBeGreaterThanOrEqual(MIN_PIVOT_M - 1e-9);
      closeTo(direction(next), direction(start), 1e-6);
      current = next;
      anchor = next.anchor;
    }
    expect(shortestStep).toBeGreaterThan(0.029);
    expect(current.position.distanceTo(start.position)).toBeGreaterThan(limit + 0.3);
  });

  it('stops at the edge of the studio when zooming or flying out, and lets the user back in', () => {
    let current = pose();
    const anchor = new Vector3(1.75, 0.96, 0);
    for (let i = 0; i < 100; i += 1) current = zoomPose(current, anchor, 200);
    expect(current.position.length()).toBeLessThan(MAX_RANGE_M + 1);
    expect(zoomPose(current, anchor, -100).position.distanceTo(current.position)).toBeGreaterThan(0.1);

    for (let i = 0; i < 2000; i += 1) {
      const step = flyStep(current, new Set(['KeyS']), true, 0.05);
      if (!step) break;
      current = { position: current.position.add(step), target: current.target.add(step) };
    }
    expect(current.position.length()).toBeLessThan(MAX_RANGE_M + 1);
    expect(flyStep(current, new Set(['KeyS']), true, 0.05)).toBeNull();
    expect(flyStep(current, new Set(['KeyW']), true, 0.05)).not.toBeNull();
  });

  it('flies along the view, sideways and vertically, at the same speed for any frame rate', () => {
    const start = pose();
    const fly = (...codes: string[]) => flyStep(start, new Set(codes), false, 0.02)!;
    closeTo(fly('KeyW').normalize(), direction(start));
    expect(fly('KeyD').dot(direction(start))).toBeCloseTo(0, 9);
    expect(fly('KeyD').y).toBeCloseTo(0, 9);
    closeTo(fly('KeyE').normalize(), new Vector3(0, 1, 0));
    expect(fly('KeyW', 'KeyD').length()).toBeCloseTo(fly('KeyW').length(), 9);
    expect(flyStep(start, new Set(['KeyW', 'KeyS']), false, 0.02)).toBeNull();
    expect(flyStep(start, new Set(['KeyW']), true, 0.02)!.length()).toBeCloseTo(3 * fly('KeyW').length(), 9);
    expect(flyStep(start, new Set(['KeyW']), false, 0.04)!.length()).toBeCloseTo(2 * fly('KeyW').length(), 9);
    const down: CameraPose = { position: new Vector3(0, 3, 0), target: new Vector3(0, 0, 0) };
    expect(flyStep(down, new Set(['KeyD']), false, 0.02)!.length()).toBeGreaterThan(0);
  });

  it('focuses straight on a part from the current side', () => {
    const start = pose();
    const part = new Vector3(1.6, 1.2, 0.2);
    const next = focusPose(start, part);
    closeTo(next.target, part);
    closeTo(direction(next), direction(start));
    expect(next.position.distanceTo(part)).toBeLessThan(start.position.distanceTo(part));
  });

  it('reads mouse wheels, Firefox line scrolling and trackpad pinches on one scale', () => {
    expect(wheelPixels({ deltaY: 100, deltaMode: 0, ctrlKey: false })).toBe(100);
    expect(wheelPixels({ deltaY: 3, deltaMode: 1, ctrlKey: false })).toBe(99);
    expect(wheelPixels({ deltaY: -4, deltaMode: 0, ctrlKey: true })).toBe(-32);
    expect(wheelPixels({ deltaY: 5000, deltaMode: 0, ctrlKey: false })).toBe(240);
  });
});
