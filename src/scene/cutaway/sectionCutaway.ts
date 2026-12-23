import * as THREE from 'three';

/** Removed region of a sectioned part in node space: [minX, minY, minZ, maxX, maxY, maxZ] in metres. */
export type SectionRegion = readonly number[];
export type SectionRegions = Readonly<Record<string, SectionRegion>>;

const SECTION_SUFFIX = '_Section';

/**
 * Fresnel shell showing only the quarter that the museum section removed, so the cut parts stay legible as a
 * whole without fighting the coincident section solid for depth.
 */
function createGhostMaterial(region: SectionRegion): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'sectionGhost',
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uMin: { value: new THREE.Vector3(region[0], region[1], region[2]) },
      uMax: { value: new THREE.Vector3(region[3], region[4], region[5]) },
      uTint: { value: new THREE.Color('#c9d6e6') },
    },
    vertexShader: `
      varying vec3 vPos;
      varying vec3 vNrm;
      varying vec3 vView;
      void main() {
        vPos = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNrm = normalMatrix * normal;
        vView = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uMin;
      uniform vec3 uMax;
      uniform vec3 uTint;
      varying vec3 vPos;
      varying vec3 vNrm;
      varying vec3 vView;
      void main() {
        if (any(lessThan(vPos, uMin)) || any(greaterThan(vPos, uMax))) discard;
        float facing = abs(dot(normalize(vNrm), normalize(vView)));
        float rim = pow(1.0 - facing, 3.0);
        gl_FragColor = vec4(uTint * 0.6, 0.012 + 0.17 * rim);
        #include <colorspace_fragment>
      }`,
  });
}

/** Name of the CAD node that owns a mesh (GLTFLoader appends `_geo`, `_geo_1`… to primitive meshes). */
export function owningNodeName(obj: THREE.Object3D): string {
  let cur: THREE.Object3D | null = obj;
  while (cur && /_geo(_\d+)?$/.test(cur.name)) cur = cur.parent;
  return cur?.name ?? '';
}

/** Meshes that belong to the node itself, not to its child nodes. */
export function ownMeshes(node: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  node.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && owningNodeName(mesh) === node.name) out.push(mesh);
  });
  return out;
}

export function hasSections(nodes: Record<string, THREE.Object3D>): boolean {
  return Object.keys(nodes).some((name) => name.endsWith(SECTION_SUFFIX));
}

/**
 * Swaps full parts for their B-Rep `*_Section` twins (and a ghost of the removed quarter) in cutaway mode.
 * Listed nodes without a twin turn into a ghost completely. `hidden` lists nodes that stay invisible in either mode, e.g. the turbo on a naturally aspirated preset.
 */
export function applySectionCutaway(
  nodes: Record<string, THREE.Object3D>,
  regions: SectionRegions,
  cutaway: boolean,
  hidden: (name: string) => boolean = () => false,
): void {
  for (const [name, region] of Object.entries(regions)) {
    const full = nodes[name];
    const section = nodes[`${name}${SECTION_SUFFIX}`];
    if (!full) continue;
    if (section) section.visible = cutaway && !hidden(name);
    for (const mesh of ownMeshes(full)) {
      if (!mesh.userData.__solidMaterial) mesh.userData.__solidMaterial = mesh.material;
      if (cutaway && !mesh.userData.__ghostMaterial) mesh.userData.__ghostMaterial = createGhostMaterial(region);
      mesh.material = cutaway ? mesh.userData.__ghostMaterial : mesh.userData.__solidMaterial;
      mesh.castShadow = !cutaway;
      mesh.receiveShadow = !cutaway;
    }
  }
}

/** Legacy see-through cutaway for user-supplied GLBs without section solids. */
export function applyTranslucentCutaway(scene: THREE.Object3D, patterns: RegExp, cutaway: boolean, opacity = 0.18): void {
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !patterns.test(owningNodeName(mesh))) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((mat) => {
      mat.transparent = cutaway;
      mat.opacity = cutaway ? opacity : 1;
      mat.depthWrite = !cutaway;
      mat.needsUpdate = true;
    });
  });
}
