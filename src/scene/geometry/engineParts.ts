import * as THREE from 'three';

/**
 * Beveled forged teardrop/crescent crankshaft counterweight web.
 * Centered on Z; mount with rotation={[0, Math.PI / 2, 0]} on an X-axis crank.
 */
export function createCrankWebGeometry(crankRadius: number): THREE.ExtrudeGeometry {
  const rPin = 0.055;
  const rTail = 0.135;
  const shape = new THREE.Shape();

  // Rounded nose around crankpin (+Y = crankRadius)
  shape.absarc(0, crankRadius, rPin, 0, Math.PI, false);
  // Tapered waist down to flared counterweight tail (-Y)
  shape.lineTo(-rTail * 0.72, -0.02);
  shape.absarc(0, -0.02, rTail, Math.PI * 1.12, Math.PI * 1.88, false);
  shape.lineTo(rPin, crankRadius);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 18,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Extruded forged H-beam connecting rod centered on origin (axis along Y,
 * big-end at -rodLength/2, small-end at +rodLength/2).
 */
export function createConRodGeometry(rodLength: number): THREE.ExtrudeGeometry {
  const half = rodLength * 0.5;
  const bigR = 0.054;
  const smallR = 0.032;

  const shape = new THREE.Shape();
  shape.absarc(0, -half, bigR, Math.PI * 0.82, Math.PI * 2.18, false);
  shape.lineTo(0.024, -half + bigR * 0.8);
  shape.lineTo(0.017, half - smallR * 0.65);
  shape.absarc(0, half, smallR, -Math.PI * 0.15, Math.PI * 1.15, false);
  shape.lineTo(-0.017, half - smallR * 0.65);
  shape.lineTo(-0.024, -half + bigR * 0.8);
  shape.closePath();

  const bigHole = new THREE.Path();
  bigHole.absarc(0, -half, 0.033, 0, Math.PI * 2, true);
  shape.holes.push(bigHole);

  const smallHole = new THREE.Path();
  smallHole.absarc(0, half, 0.019, 0, Math.PI * 2, true);
  shape.holes.push(smallHole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Egg-shaped automotive cam lobe centered on Z, with peak lift nose pointing along -Y.
 */
export function createCamLobeGeometry(baseRadius: number, lift: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const segs = 36;
  for (let i = 0; i <= segs; i += 1) {
    const a = (i / segs) * Math.PI * 2;
    // Smooth harmonic nose centered at -Y (a = -PI/2 => sin(a) = -1)
    const nose = Math.max(0, -Math.sin(a));
    const r = baseRadius + lift * Math.pow(nose, 3.2);
    const x = r * Math.cos(a);
    const y = r * Math.sin(a);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.002,
    bevelSegments: 2,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Real helical coil valve spring spanning y = 0 (seat) to y = height (retainer).
 * Scaling scale.y compresses/rebounds the spring cleanly toward the head seat.
 */
export function createHelicalSpringGeometry(
  radius: number,
  height: number,
  coils: number,
  wireRadius: number,
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const totalSteps = coils * 14;
  for (let i = 0; i <= totalSteps; i += 1) {
    const t = i / totalSteps;
    const angle = t * coils * Math.PI * 2;
    pts.push(new THREE.Vector3(radius * Math.cos(angle), t * height, radius * Math.sin(angle)));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, totalSteps, wireRadius, 6, false);
}

/**
 * Tulip-profiled poppet valve turned via LatheGeometry (head at y = 0, stem up to stemLength).
 */
export function createValveGeometry(stemLength: number, headRadius: number): THREE.LatheGeometry {
  const stemR = 0.0065;
  const pts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(headRadius, 0.002),
    new THREE.Vector2(headRadius * 0.94, 0.009),
    new THREE.Vector2(headRadius * 0.42, 0.022),
    new THREE.Vector2(stemR, 0.04),
    new THREE.Vector2(stemR, stemLength),
    new THREE.Vector2(0.001, stemLength),
  ];
  return new THREE.LatheGeometry(pts, 18);
}

/**
 * Continuous closed-loop extruded timing belt wrapping crank sprocket and twin cam sprockets.
 * Lies in XY plane (X = Z_engine, Y = Y_engine); mount rotated [0, -Math.PI / 2, 0] at front nose.
 */
export function createTimingBeltGeometry(
  crankR: number,
  camY: number,
  camZ: number,
  camR: number,
  width: number,
): THREE.ExtrudeGeometry {
  const thick = 0.015;

  const makeLoop = (pad: number) => {
    const cr = crankR + pad;
    const mr = camR + pad;
    const path = new THREE.Path();
    path.absarc(0, 0, cr, Math.PI * 1.15, Math.PI * 1.85, false);
    path.absarc(camZ, camY, mr, -Math.PI * 0.15, Math.PI * 0.5, false);
    path.absarc(-camZ, camY, mr, Math.PI * 0.5, Math.PI * 1.15, false);
    path.closePath();
    return path;
  };

  const outerPath = makeLoop(thick);
  const shape = new THREE.Shape(outerPath.getPoints(48));
  shape.holes.push(makeLoop(0));

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 1,
  });
  // Center ONLY on Z (extrusion depth) — preserve exact Y=0 (crank) to Y=camY (cam sprockets)!
  geo.translate(0, 0, -width * 0.5);
  geo.computeVertexNormals();
  return geo;
}
