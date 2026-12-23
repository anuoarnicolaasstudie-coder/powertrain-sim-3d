import * as THREE from 'three';
import { getCarbonTwillTexture, isPbrRole, STUDIO_PBR, type PbrRole } from './pbrPalette';
import { installSurfaceDetail } from './surfaceDetail';

export {
  applyBrakeRotorGlow,
  applyExhaustGlow,
  applyExhaustHeatTint,
  applyTurboHeatGlow,
  installChassisXrayShader,
  installFrontRotorGlowShader,
  setChassisXrayState,
  updateFrontRotorGlowUniform,
} from './thermalAndXray';

/** Finish guess for user-supplied GLBs whose materials are not named after a palette role. */
function resolveRoleForNodeName(nodeName: string): PbrRole | null {
  const n = nodeName.toLowerCase();
  if (n.includes('pcb') || n.includes('gatedriver')) return 'pcbGreen';
  if (n.includes('coldplate')) return 'cncBillet';
  if (n.includes('rotor_l_hat') || n.includes('rotor_r_hat')) return 'carburizedGear';
  if (n.includes('valvecover') || n.includes('shiftfork')) return 'rossoCrinkle';
  if (n.includes('caliper') || n.includes('frontcalipers') || n.includes('_spring')) return 'rossoCaliper';
  if (n.includes('hvcable') || n.includes('hvbusbar')) return 'safetyOrangeHv';
  if (n.includes('rotormagnet')) return 'brightMagnet';
  if (n === 'rotor' || (n.includes('rotor') && !n.includes('rotor_l') && !n.includes('rotor_r'))) {
    return 'siliconSteel';
  }
  if (n.includes('statorcore')) return 'siliconSteel';
  if (n.includes('copper') || n.includes('hairpin')) return 'brushedCopper';
  if (n.includes('synchro') || n.includes('blocker')) return 'warmBrass';
  if (n.includes('exhaustheader') || n.includes('iceexhaustpipes')) return 'titaniumHeader';
  if (n.includes('turbohousing')) return 'turbineInconel';
  if (n.includes('turbocompressor')) return 'cncBillet';
  if (n.includes('turbowheel')) return 'mirrorSteel';
  if (n.includes('chassismonocoque') || n.includes('monocoque')) return 'twillCarbon';
  if (n.includes('tire') || n.includes('timing') || n.includes('belt')) return 'matteCarbonRubber';
  if (n.includes('oilpan')) return 'forgedSteel';
  if (
    n.includes('intakecam') ||
    n.includes('exhaustcam') ||
    n.includes('outputshaft') ||
    n.includes('inputshaft')
  ) {
    return 'mirrorSteel';
  }
  if (
    n.includes('block') ||
    n.includes('cylinderhead') ||
    n.includes('intakemanifold') ||
    n.includes('evmotor') ||
    n.includes('invertercover') ||
    n.includes('gearboxhousing') ||
    n.includes('diffhousing') ||
    n.includes('upright') ||
    n.includes('chassissubframe') ||
    n.includes('rearsusp')
  ) {
    return 'castAluminum';
  }
  if (
    n.includes('piston') ||
    n.includes('throttleplate') ||
    n.includes('wheel_l') ||
    n.includes('wheel_r') ||
    n.includes('frontwheel_') ||
    n.includes('frontwheels_rim') ||
    n.includes('rotor_l') ||
    n.includes('rotor_r') ||
    n.includes('coilover_')
  ) {
    return 'cncBillet';
  }
  if (
    n.includes('crankshaft') ||
    n.includes('conrod') ||
    n.includes('flywheel') ||
    n.includes('driveshaft') ||
    n.includes('countershaft') ||
    n.includes('selectorrail')
  ) {
    return 'forgedSteel';
  }
  if (
    n.includes('maingear') ||
    n.includes('countergear') ||
    n.includes('diffpinion') ||
    n.includes('diffring')
  ) {
    return 'carburizedGear';
  }
  return null;
}

const PRESERVE_MULTI_COLOR_NODES = [
  'inverterinternals',
  'accessories',
  'oildipstick',
  'icecoolingexhaust',
  'evbatterypack',
  'frontaxlesteering',
  'turbowastegate',
  'turbooilfeed',
];

function ensurePlanarUvs(geo: THREE.BufferGeometry): void {
  if (geo.attributes.uv || !geo.attributes.position) return;
  const pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    uvs[i * 2] = (x + z) * 2.2;
    uvs[i * 2 + 1] = (y + x * 0.35) * 2.2;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/** Applies one palette finish (colour, metalness, roughness and procedural micro-surface). */
function applyRole(target: THREE.MeshStandardMaterial, role: PbrRole): void {
  const spec = STUDIO_PBR[role];
  target.color.set(spec.color);
  target.metalness = spec.metalness;
  target.roughness = spec.roughness;
  target.envMapIntensity = role === 'twillCarbon' ? 1.85 : 1.15;
  if (role === 'twillCarbon') target.map = getCarbonTwillTexture();
  installSurfaceDetail(target, spec.surface);
}

function toClearcoat(std: THREE.MeshStandardMaterial): THREE.MeshPhysicalMaterial {
  const coated = new THREE.MeshPhysicalMaterial({
    name: std.name,
    color: std.color,
    metalness: std.metalness,
    roughness: std.roughness,
    clearcoat: 0.45,
    clearcoatRoughness: 0.16,
  });
  std.dispose();
  return coated;
}

/**
 * Clones materials per mesh on a loaded GLB scene so heat tint, X-RAY and hover highlights remain isolated
 * per part, and applies the studio finish named by the GLB material (or guessed from the node name).
 */
export function prepareLoadedSceneMaterials(scene: THREE.Group): void {
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material || mesh.userData.__pbrPrepared) return;
    mesh.userData.__pbrPrepared = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const nodeName = obj.name || obj.parent?.name || '';
    const lower = nodeName.toLowerCase();
    const keepColor = PRESERVE_MULTI_COLOR_NODES.some((k) => lower.includes(k));
    const source = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

    const prepared = source.map((original) => {
      const mat = original.clone() as THREE.MeshStandardMaterial;
      if (!mat.isMeshStandardMaterial) return mat;
      const role = isPbrRole(mat.name) ? mat.name : keepColor ? null : resolveRoleForNodeName(nodeName);
      let target = mat;
      if (role === 'twillCarbon') {
        ensurePlanarUvs(mesh.geometry);
        if (!(mat as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) target = toClearcoat(mat);
      }
      if (role) applyRole(target, role);
      else target.envMapIntensity = 1.15;
      if (!mesh.geometry.attributes.normal) target.flatShading = true;
      target.userData.__baseColor = target.color.clone();
      target.needsUpdate = true;
      return target;
    });
    mesh.material = Array.isArray(mesh.material) ? prepared : prepared[0];
  });
}
