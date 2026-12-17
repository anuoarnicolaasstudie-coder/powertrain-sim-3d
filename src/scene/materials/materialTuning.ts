import * as THREE from 'three';
import { STUDIO_PBR, type PbrRole } from './pbrPalette';

function resolveRoleForNodeName(nodeName: string): PbrRole | null {
  const n = nodeName.toLowerCase();
  if (n.includes('pcb') || n.includes('gatedriver')) return 'pcbGreen';
  if (n.includes('coldplate')) return 'cncBillet';
  if (n.includes('rotor_l_hat') || n.includes('rotor_r_hat')) return 'carburizedGear';
  if (n.includes('valvecover') || n.includes('shiftfork')) return 'rossoCrinkle';
  if (n.includes('caliper')) return 'rossoCaliper';
  if (n.includes('hvcable')) return 'safetyOrangeHv';
  if (n.includes('rotormagnet')) return 'brightMagnet';
  if (n === 'rotor' || (n.includes('rotor') && !n.includes('rotor_l') && !n.includes('rotor_r'))) {
    return 'siliconSteel';
  }
  if (n.includes('statorcore')) return 'siliconSteel';
  if (n.includes('copper') || n.includes('hairpin')) return 'brushedCopper';
  if (n.includes('synchro') || n.includes('blocker')) return 'warmBrass';
  if (n.includes('exhaust')) return 'titaniumHeader';
  if (n.includes('tire') || n.includes('timing') || n.includes('belt')) return 'matteCarbonRubber';
  if (n.includes('oilpan')) return 'forgedSteel';
  if (
    n.includes('block') ||
    n.includes('cylinderhead') ||
    n.includes('intakemanifold') ||
    n.includes('evmotor') ||
    n.includes('invertercover') ||
    n.includes('gearboxhousing') ||
    n.includes('diffhousing') ||
    n.includes('upright')
  ) {
    return 'castAluminum';
  }
  if (
    n.includes('piston') ||
    n.includes('intakecam') ||
    n.includes('exhaustcam') ||
    n.includes('throttleplate') ||
    n.includes('wheel_l') ||
    n.includes('wheel_r') ||
    n.includes('rotor_l') ||
    n.includes('rotor_r') ||
    n.includes('outputshaft') ||
    n.includes('inputshaft')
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
  if (n.includes('pcb') || n.includes('gatedriver')) return 'pcbGreen';
  return null;
}

/**
 * Clones materials per mesh on a loaded GLB scene so cutaway, heat tint, and hover
 * highlights remain isolated per part, and applies studio PBR finishes by node name.
 */
export function prepareLoadedSceneMaterials(scene: THREE.Group): void {
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;

    if (!mesh.userData.__pbrPrepared) {
      mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map((m) => m.clone())
        : mesh.material.clone();
      mesh.userData.__pbrPrepared = true;
    }

    const nodeName = obj.name || obj.parent?.name || '';
    const role = resolveRoleForNodeName(nodeName);
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

    mats.forEach((mat) => {
      const std = mat as THREE.MeshStandardMaterial;
      if (!std.isMeshStandardMaterial) return;
      if (role) {
        const spec = STUDIO_PBR[role];
        const lower = nodeName.toLowerCase();
        if (!lower.includes('inverterinternals') && !lower.includes('accessories')) {
          std.color.set(spec.color);
          std.metalness = spec.metalness;
          std.roughness = spec.roughness;
        }
      }
      if (!mesh.userData.__baseColor) {
        mesh.userData.__baseColor = std.color.clone();
        mesh.userData.__baseEmissive = std.emissive.clone();
        mesh.userData.__baseEmissiveIntensity = std.emissiveIntensity;
      }
      std.envMapIntensity = 1.18;
      std.needsUpdate = true;
    });
  });
}

const COOL_HEADER_COLOR = new THREE.Color('#b68a62');
const WARM_HEADER_COLOR = new THREE.Color('#9a7ea6');
const HOT_HEADER_COLOR = new THREE.Color('#e07846');
const HEADER_EMISSIVE = new THREE.Color('#ea580c');

/**
 * Updates exhaust header titanium heat tint and subtle thermal glow from core temp (C).
 */
export function applyExhaustHeatTint(
  mat: THREE.MeshStandardMaterial,
  tempC: number,
  loadRatio: number,
): void {
  const heatNorm = THREE.MathUtils.clamp((tempC - 90) / 220 + loadRatio * 0.45, 0, 1);
  if (heatNorm < 0.5) {
    mat.color.copy(COOL_HEADER_COLOR).lerp(WARM_HEADER_COLOR, heatNorm * 2);
  } else {
    mat.color.copy(WARM_HEADER_COLOR).lerp(HOT_HEADER_COLOR, (heatNorm - 0.5) * 2);
  }
  mat.emissive.copy(HEADER_EMISSIVE);
  mat.emissiveIntensity = Math.max(0, (heatNorm - 0.42) * 1.15);
}
