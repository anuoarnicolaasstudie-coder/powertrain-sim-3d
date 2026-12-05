import * as THREE from 'three';

/**
 * Generates an extruded, beveled involute-style spur gear centered at origin.
 * Gear axis lies along Z (teeth in XY plane); rotate mesh by [0, Math.PI / 2, 0]
 * to mount on an X-axis driveline shaft.
 */
export function createSpurGearGeometry(
  pitchRadius: number,
  teeth: number,
  thickness: number,
  boreRadius: number,
): THREE.ExtrudeGeometry {
  const safeTeeth = Math.max(12, Math.min(42, Math.round(teeth)));
  const safePitch = Math.max(0.06, pitchRadius);
  const moduleVal = (2 * safePitch) / safeTeeth;

  const addendum = Math.min(moduleVal * 0.88, safePitch * 0.16);
  const dedendum = Math.min(moduleVal * 1.12, safePitch * 0.22);
  const outerR = safePitch + addendum;
  const rootR = Math.max(boreRadius + 0.014, safePitch - dedendum);

  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / safeTeeth;

  for (let i = 0; i < safeTeeth; i += 1) {
    const base = i * step;
    const a0 = base;
    const a1 = base + step * 0.16;
    const a2 = base + step * 0.28;
    const a3 = base + step * 0.50;
    const a4 = base + step * 0.62;

    const p0x = rootR * Math.cos(a0);
    const p0y = rootR * Math.sin(a0);
    if (i === 0) {
      shape.moveTo(p0x, p0y);
    } else {
      shape.lineTo(p0x, p0y);
    }

    shape.lineTo(rootR * Math.cos(a1), rootR * Math.sin(a1));
    shape.lineTo(outerR * Math.cos(a2), outerR * Math.sin(a2));
    shape.lineTo(outerR * Math.cos(a3), outerR * Math.sin(a3));
    shape.lineTo(rootR * Math.cos(a4), rootR * Math.sin(a4));
  }
  shape.closePath();

  const safeBore = Math.max(0.012, Math.min(boreRadius, rootR * 0.68));
  const hole = new THREE.Path();
  hole.absarc(0, 0, safeBore, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const bevelThickness = Math.min(0.008, thickness * 0.14);
  const bevelSize = Math.min(0.005, moduleVal * 0.18);

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, thickness - bevelThickness * 2),
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 10,
  });

  geometry.center();
  geometry.computeVertexNormals();
  return geometry;
}
