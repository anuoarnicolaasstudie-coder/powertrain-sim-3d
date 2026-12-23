import * as THREE from 'three';
import roles from './pbrRoles.json';

/** Finishes shared with the CAD pipeline: every GLB material written by `cad/export_utils.py` is named after a role. */
export type PbrRole = keyof typeof roles;

export type SurfaceFinish =
  | 'none'
  | 'cast'
  | 'castFine'
  | 'machined'
  | 'turned'
  | 'honed'
  | 'crinkle'
  | 'laminated'
  | 'temper';

export interface PbrSpec {
  readonly label: string;
  readonly color: string;
  readonly metalness: number;
  readonly roughness: number;
  readonly surface: SurfaceFinish;
}

export const STUDIO_PBR = roles as Record<PbrRole, PbrSpec>;

export function isPbrRole(name: string): name is PbrRole {
  return Object.prototype.hasOwnProperty.call(roles, name);
}

export function createStudioMaterialProps(role: PbrRole) {
  const spec = STUDIO_PBR[role];
  return {
    color: spec.color,
    metalness: spec.metalness,
    roughness: spec.roughness,
  };
}

let cachedTwillTexture: THREE.CanvasTexture | null = null;

/**
 * Generates an offline procedural 2x2 twill carbon weave CanvasTexture (zero external fetches).
 */
export function getCarbonTwillTexture(): THREE.CanvasTexture | null {
  if (cachedTwillTexture) return cachedTwillTexture;
  if (typeof document === 'undefined') return null;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#c8cfd9';
  ctx.fillRect(0, 0, size, size);
  const step = 8;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const diag = ((x / step + y / step) % 4 + 4) % 4;
      ctx.fillStyle = diag < 2 ? '#ffffff' : '#96a0b0';
      ctx.fillRect(x, y, step - 1, step - 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedTwillTexture = tex;
  return tex;
}
