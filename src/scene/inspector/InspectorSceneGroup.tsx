import { useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import type * as THREE from 'three';
import { applyPartHighlightPass } from './partHighlight';
import { INSPECTABLE_ROOT, pickPartHit } from './pickPart';

interface InspectorSceneGroupProps {
  selectedPart: string | null;
  hoveredPart: string | null;
  onHoverPart: (part: string | null) => void;
  onSelectPart: (part: string | null) => void;
  children: React.ReactNode;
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
    const hitName = pickPartHit(e.intersections)?.name ?? null;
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
    // The second click of a double-click focuses the camera and must not undo the selection
    if (e.delta > 4 || e.nativeEvent.detail > 1) return;
    const hitName = pickPartHit(e.intersections)?.name ?? null;
    if (hitName) {
      onSelectPart(selectedPart === hitName ? null : hitName);
    }
  };

  return (
    <group
      ref={rootRef}
      name={INSPECTABLE_ROOT}
      onPointerMove={handlePointerMove}
      onPointerOut={handlePointerOut}
      onClick={handleClick}
    >
      {children}
    </group>
  );
}
