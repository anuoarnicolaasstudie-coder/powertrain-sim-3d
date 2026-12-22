import * as THREE from 'three';
import type { SurfaceFinish } from './pbrPalette';

/**
 * Procedural micro-surface shader for the CAD finishes: sand-cast grain, die-cast skin, fly-cut and turned
 * tool marks, plateau-honed bores, crinkle paint, lamination edges and stainless temper colours.
 *
 * The pattern lives in object space (metres in the GLB, millimetres in the shader), so it needs no UVs or
 * textures, stays glued to moving parts and fades out before it can alias.
 */
const FINISH_ID: Record<Exclude<SurfaceFinish, 'none'>, number> = {
  cast: 1,
  castFine: 2,
  machined: 3,
  turned: 4,
  honed: 5,
  crinkle: 6,
  laminated: 7,
  temper: 8,
};

const VERTEX_HEAD = `#include <common>
varying vec3 vSurfPos;
varying vec3 vSurfNrm;`;

const VERTEX_BODY = `#include <begin_vertex>
vSurfPos = position * 1000.0;
vSurfNrm = normal;`;

const FRAGMENT_HEAD = `#include <common>
varying vec3 vSurfPos;
varying vec3 vSurfNrm;
uniform mat3 normalMatrix;
float surfHash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
// Value noise with analytic gradient (xyz = gradient, w = value 0..1)
vec4 surfNoise(vec3 x) {
  vec3 i = floor(x), w = fract(x);
  vec3 u = w * w * w * (w * (w * 6.0 - 15.0) + 10.0);
  vec3 du = 30.0 * w * w * (w * (w - 2.0) + 1.0);
  float a = surfHash(i), b = surfHash(i + vec3(1, 0, 0)), c = surfHash(i + vec3(0, 1, 0)), d = surfHash(i + vec3(1, 1, 0));
  float e = surfHash(i + vec3(0, 0, 1)), f = surfHash(i + vec3(1, 0, 1)), g = surfHash(i + vec3(0, 1, 1)), h = surfHash(i + vec3(1, 1, 1));
  float k1 = b - a, k2 = c - a, k3 = e - a, k4 = a - b - c + d, k5 = a - c - e + g, k6 = a - b - e + f;
  float k7 = -a + b + c - d + e - f - g + h;
  return vec4(
    du * vec3(k1 + k4 * u.y + k6 * u.z + k7 * u.y * u.z, k2 + k5 * u.z + k4 * u.x + k7 * u.z * u.x, k3 + k6 * u.x + k5 * u.y + k7 * u.x * u.y),
    a + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z);
}
// Rotates the noise lattice off the casting axes so that flat faces do not show its grid
const mat3 SURF_TILT = mat3(0.36, 0.48, -0.80, -0.80, 0.60, 0.0, 0.48, 0.64, 0.60);
vec4 surfGrain(vec3 x) {
  vec4 g = surfNoise(SURF_TILT * x);
  return vec4(g.xyz * SURF_TILT, g.w);
}
float surfFade(float freq, float px) { return 1.0 - smoothstep(0.10, 0.42, freq * px); }`;

/** Computes `surfGrad` (bump gradient), `surfRough` (roughness offset) and tints diffuseColor. */
const FRAGMENT_DETAIL = `#include <color_fragment>
vec3 surfGrad = vec3(0.0);
float surfRough = 0.0;
{
  vec3 p = vSurfPos, n = normalize(vSurfNrm);
  float px = length(fwidth(p)) * 0.6;
#if SURFACE_ID == 1 || SURFACE_ID == 2
  float coarse = SURFACE_ID == 1 ? 1.0 : 1.9;
  vec4 g1 = surfGrain(p * 2.3 * coarse), g2 = surfGrain(p * 0.85 * coarse + 31.0);
  float f1 = surfFade(2.3 * coarse, px), f2 = surfFade(0.85 * coarse, px);
  float amp = SURFACE_ID == 1 ? 1.0 : 0.42;
  surfGrad = amp * (g1.xyz * 0.20 * f1 + g2.xyz * 0.10 * f2);
  surfRough = amp * ((g1.w - 0.5) * 0.16 * f1 + (g2.w - 0.5) * 0.10);
  diffuseColor.rgb *= 1.0 + amp * (surfGrain(p * 0.045).w - 0.5) * 0.12;
#elif SURFACE_ID == 3
  vec3 an = abs(n);
  vec2 q = an.y > an.x && an.y > an.z ? p.xz : (an.x > an.z ? p.yz : p.xy);
  vec2 rel = q - vec2(-38.0, 61.0);
  float len = max(length(rel), 1.0), ph = len * 7.5;
  float fade = surfFade(1.2, px);
  vec2 dir = rel / len * cos(ph) * 0.16 * fade;
  surfGrad = an.y > an.x && an.y > an.z ? vec3(dir.x, 0.0, dir.y) : (an.x > an.z ? vec3(0.0, dir) : vec3(dir, 0.0));
  surfRough = sin(len * 0.55 + 3.0 * surfNoise(p * 0.05).w) * 0.05;
#elif SURFACE_ID == 4
  float fade = surfFade(1.6, px);
  surfGrad = vec3(cos(p.x * 10.0) * 0.07 * fade, 0.0, 0.0);
  surfRough = (surfNoise(vec3(p.x * 1.4, p.yz * 0.12)).w - 0.5) * 0.09;
#elif SURFACE_ID == 5
  vec3 t = vec3(-n.z, 0.0, n.x);
  float u = atan(n.z, n.x) * 43.0;
  float h1 = u * 0.9 + p.y * 2.0, h2 = u * 0.9 - p.y * 2.0, fade = surfFade(0.7, px);
  surfGrad = fade * 0.10 * (cos(h1 * 3.0) * (t * 0.9 + vec3(0, 2, 0)) + cos(h2 * 3.0) * (t * 0.9 - vec3(0, 2, 0)));
  surfRough = (sin(h1 * 0.8) * sin(h2 * 0.8)) * 0.05;
#elif SURFACE_ID == 6
  vec4 c1 = surfGrain(p * 1.3), c2 = surfGrain(p * 2.7 + 17.0);
  float f1 = surfFade(1.3, px), f2 = surfFade(2.7, px);
  surfGrad = -sign(c1.w - 0.5) * c1.xyz * 0.85 * f1 - sign(c2.w - 0.5) * c2.xyz * 0.45 * f2;
  float ridge = 1.0 - abs(c1.w - 0.5) * 2.0;
  diffuseColor.rgb *= mix(1.0, 0.80 + 0.28 * ridge, f1);
  surfRough = (0.5 - ridge) * 0.14 * f1;
#elif SURFACE_ID == 7
  float fade = surfFade(1.4, px) * (1.0 - smoothstep(0.6, 0.95, abs(n.x)));
  float s = p.x * 8.976;
  surfGrad = vec3(cos(s) * 0.42 * fade, 0.0, 0.0);
  float sheet = surfHash(vec3(floor(p.x / 0.7), 3.0, 7.0));
  diffuseColor.rgb *= 1.0 + ((sheet - 0.5) * 0.30 + sin(s) * 0.14) * fade;
#elif SURFACE_ID == 8
  float reach = clamp((length(p - vec3(p.x, 250.0, -96.0)) - 6.0) / 170.0 + (surfNoise(p * 0.03).w - 0.5) * 0.22, 0.0, 1.0);
  vec3 steel = diffuseColor.rgb;
  vec3 straw = vec3(0.60, 0.37, 0.12), bronze = vec3(0.36, 0.15, 0.06), violet = vec3(0.19, 0.08, 0.22), blue = vec3(0.07, 0.15, 0.34);
  vec3 temper = mix(blue, violet, smoothstep(0.04, 0.20, reach));
  temper = mix(temper, bronze, smoothstep(0.18, 0.38, reach));
  temper = mix(temper, straw, smoothstep(0.36, 0.62, reach));
  temper = mix(temper, steel, smoothstep(0.60, 0.98, reach));
  diffuseColor.rgb = mix(steel, temper, 0.72);
  surfRough = (surfNoise(p * 0.25).w - 0.5) * 0.10;
#endif
}`;

const FRAGMENT_ROUGHNESS = `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor + surfRough, 0.04, 1.0);`;

const FRAGMENT_NORMAL = `#include <normal_fragment_maps>
{
  vec3 gv = normalMatrix * surfGrad / max(length(normalMatrix[0]), 1e-6);
  normal = normalize(normal - (gv - normal * dot(gv, normal)));
}`;

/** Adds the procedural finish to a standard material (idempotent, no-op for smooth finishes). */
export function installSurfaceDetail(mat: THREE.MeshStandardMaterial, finish: SurfaceFinish): void {
  if (finish === 'none' || mat.userData.__surfaceFinish) return;
  mat.userData.__surfaceFinish = finish;
  const id = FINISH_ID[finish];
  mat.customProgramCacheKey = () => `surface-detail-${id}`;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_HEAD)
      .replace('#include <begin_vertex>', VERTEX_BODY);
    shader.fragmentShader = `#define SURFACE_ID ${id}\n${shader.fragmentShader}`
      .replace('#include <common>', FRAGMENT_HEAD)
      .replace('#include <color_fragment>', FRAGMENT_DETAIL)
      .replace('#include <roughnessmap_fragment>', FRAGMENT_ROUGHNESS)
      .replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL);
  };
}
