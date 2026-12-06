import * as THREE from 'three';

/**
 * 4-into-1 swept tubular exhaust headers curving cleanly from the -Z cylinder head ports
 * down into a unified rear-angled collector pipe.
 */
export function createExhaustHeaderGeos(cylinderX: readonly number[]): THREE.TubeGeometry[] {
  return cylinderX.map((cx, idx) => {
    const outerArcZ = idx === 0 || idx === 3 ? -0.58 : -0.52;
    const dropY = 0.24 - idx * 0.012;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx, 0.72, -0.24),
      new THREE.Vector3(cx, 0.72, -0.39),
      new THREE.Vector3(cx * 0.82, 0.54, outerArcZ),
      new THREE.Vector3(cx * 0.35 - 0.14, dropY, -0.52),
      new THREE.Vector3(-0.32, 0.14, -0.44),
    ]);
    return new THREE.TubeGeometry(curve, 26, 0.034, 12, false);
  });
}

/**
 * 4 arched cast-aluminum intake runners sweeping cleanly from the +Z cylinder head ports
 * into the cylindrical intake surge plenum.
 */
export function createIntakeRunnerGeos(cylinderX: readonly number[]): THREE.TubeGeometry[] {
  return cylinderX.map((cx) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx, 0.72, 0.24),
      new THREE.Vector3(cx, 0.77, 0.37),
      new THREE.Vector3(cx, 0.71, 0.49),
      new THREE.Vector3(cx, 0.57, 0.49),
    ]);
    return new THREE.TubeGeometry(curve, 20, 0.036, 12, false);
  });
}
