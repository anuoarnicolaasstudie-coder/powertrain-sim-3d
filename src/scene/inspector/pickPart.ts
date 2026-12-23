import type * as THREE from 'three';
import { resolveInspectablePartName } from './partCatalog';

/** Name of the group that holds every part that can be inspected or focused. */
export const INSPECTABLE_ROOT = 'InspectableRoot';

function isHierarchyVisible(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

export interface PartHit {
  name: string;
  point: THREE.Vector3;
}

/** Nearest solid part along the ray; see-through housings only count when nothing solid is behind them. */
export function pickPartHit(intersections: readonly THREE.Intersection[]): PartHit | null {
  let translucentFallback: PartHit | null = null;
  for (const hit of intersections) {
    if (!isHierarchyVisible(hit.object)) continue;
    const name = resolveInspectablePartName(hit.object);
    if (!name) continue;
    const mesh = hit.object as THREE.Mesh;
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (mat?.transparent && mat.opacity < 0.55) {
      translucentFallback ??= { name, point: hit.point };
      continue;
    }
    return { name, point: hit.point };
  }
  return translucentFallback;
}
