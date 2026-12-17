import * as THREE from 'three';
import { resolveInspectablePartName } from './partCatalog';

const SELECT_HIGHLIGHT = new THREE.Color('#da291c');
const HOVER_HIGHLIGHT = new THREE.Color('#f6e500');

/**
 * Applies subtle emissive rim highlight on hovered/selected CAD parts each frame
 * without overriding base material colors or permanent FX emissives.
 */
export function applyPartHighlightPass(
  root: THREE.Object3D | null,
  selectedPart: string | null,
  hoveredPart: string | null,
): void {
  if (!root) return;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const ownerName = resolveInspectablePartName(mesh);
    const isSelected = Boolean(ownerName && selectedPart && ownerName === selectedPart);
    const isHovered = Boolean(ownerName && hoveredPart && ownerName === hoveredPart);

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((mat) => {
      const std = mat as THREE.MeshStandardMaterial;
      if (!std.isMeshStandardMaterial) return;

      if (!mesh.userData.__inspectorSaved) {
        mesh.userData.__baseEmissiveHex = std.emissive.getHex();
        mesh.userData.__baseEmissiveInt = std.emissiveIntensity;
        mesh.userData.__inspectorSaved = true;
      }

      if (isSelected) {
        std.emissive.copy(SELECT_HIGHLIGHT);
        std.emissiveIntensity = Math.max(0.55, mesh.userData.__baseEmissiveInt as number);
        mesh.userData.__wasHighlighted = true;
      } else if (isHovered) {
        std.emissive.copy(HOVER_HIGHLIGHT);
        std.emissiveIntensity = Math.max(0.38, mesh.userData.__baseEmissiveInt as number);
        mesh.userData.__wasHighlighted = true;
      } else if (mesh.userData.__wasHighlighted) {
        std.emissive.setHex(mesh.userData.__baseEmissiveHex as number);
        std.emissiveIntensity = mesh.userData.__baseEmissiveInt as number;
        mesh.userData.__wasHighlighted = false;
      }
    });
  });
}
