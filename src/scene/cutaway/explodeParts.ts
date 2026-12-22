import * as THREE from 'three';

export type ExplodeOffsets = Readonly<Record<string, readonly [number, number, number]>>;

const SECTION_SUFFIX = '_Section';

function offsetFor(
  name: string,
  offsets: ExplodeOffsets,
  parents: Readonly<Record<string, string>>,
): readonly [number, number, number] | null {
  if (!name.endsWith(SECTION_SUFFIX)) return offsets[name] ?? null;
  // Section twins are root nodes, so they inherit the offset of the full part's parent as well
  const base = name.slice(0, -SECTION_SUFFIX.length);
  const own = offsets[base];
  if (!own) return null;
  const parent = offsets[parents[base]];
  return parent ? [own[0] + parent[0], own[1] + parent[1], own[2] + parent[2]] : own;
}

/** Smoothly damps bolt-on parts to their exploded-view offsets (node-space metres) and back. */
export function dampExplodedParts(
  nodes: Record<string, THREE.Object3D>,
  offsets: ExplodeOffsets,
  exploded: boolean,
  dt: number,
  parents: Readonly<Record<string, string>> = {},
): void {
  for (const name of Object.keys(nodes)) {
    const offset = offsetFor(name, offsets, parents);
    if (!offset) continue;
    const node = nodes[name];
    const base = (node.userData.__basePos ??= node.position.clone()) as THREE.Vector3;
    const k = exploded ? 1 : 0;
    node.position.x = THREE.MathUtils.damp(node.position.x, base.x + offset[0] * k, 8, dt);
    node.position.y = THREE.MathUtils.damp(node.position.y, base.y + offset[1] * k, 8, dt);
    node.position.z = THREE.MathUtils.damp(node.position.z, base.z + offset[2] * k, 8, dt);
  }
}
