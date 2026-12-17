import { useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { resolveInspectablePartName } from './partCatalog';
import { applyPartHighlightPass } from './partHighlight';

interface InspectorSceneGroupProps {
  selectedPart: string | null;
  hoveredPart: string | null;
  onHoverPart: (part: string | null) => void;
  onSelectPart: (part: string | null) => void;
  children: React.ReactNode;
}

function isHierarchyVisible(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function pickInspectableHit(intersections: THREE.Intersection[]): string | null {
  let translucentFallback: string | null = null;
  for (const hit of intersections) {
    if (!isHierarchyVisible(hit.object)) continue;
    const name = resolveInspectablePartName(hit.object);
    if (!name) continue;
    const mesh = hit.object as THREE.Mesh;
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const std = mat as THREE.MeshStandardMaterial | undefined;
    if (std && std.transparent && std.opacity < 0.55) {
      if (!translucentFallback) translucentFallback = name;
      continue;
    }
    return name;
  }
  return translucentFallback;
}

export function InspectorSceneGroup({
  selectedPart,
  hoveredPart,
  onHoverPart,
  onSelectPart,
  children,
}: InspectorSceneGroupProps) {
  const rootRef = useRef<THREE.Group>(null);
  const { gl } = useThree();

  useFrame(() => {
    applyPartHighlightPass(rootRef.current, selectedPart, hoveredPart);
  });

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const hitName = pickInspectableHit(e.intersections);
    gl.domElement.style.cursor = hitName ? 'pointer' : 'grab';
    if (hitName !== hoveredPart) {
      onHoverPart(hitName);
    }
  };

  const handlePointerOut = () => {
    gl.domElement.style.cursor = 'grab';
    onHoverPart(null);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 4) return;
    const hitName = pickInspectableHit(e.intersections);
    if (hitName) {
      onSelectPart(selectedPart === hitName ? null : hitName);
    }
  };

  return (
    <group
      ref={rootRef}
      onPointerMove={handlePointerMove}
      onPointerOut={handlePointerOut}
      onClick={handleClick}
    >
      {children}
    </group>
  );
}
