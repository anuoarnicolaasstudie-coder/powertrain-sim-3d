import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { POWERTRAIN_Y } from '../visualSpeed';

interface StudioPlinthProps {
  size: readonly [length: number, width: number];
  /** Transverse cradle beams: axial position, beam top height (both relative to the shaft axis) and half span. */
  cradles?: ReadonlyArray<{ x: number; topY: number; halfSpan: number }>;
}

const FLOOR = -POWERTRAIN_Y;
const PLINTH_H = 0.03;
const BEAM = 0.045;
const STEEL = { color: '#3a3d42', metalness: 0.55, roughness: 0.5 } as const;

/** Matte display plinth (hidden from below, where it would cover the whole assembly) with welded box-section cradles carrying an assembly at real support faces. */
export function StudioPlinth({ size, cradles = [] }: StudioPlinthProps) {
  const slabRef = useRef<THREE.Mesh>(null);
  useFrame(({ camera }) => {
    if (slabRef.current) slabRef.current.visible = camera.position.y > 0;
  });

  return (
    <group>
      <mesh ref={slabRef} position={[0, FLOOR + PLINTH_H / 2, 0]} receiveShadow castShadow>
        <boxGeometry args={[size[0], PLINTH_H, size[1]]} />
        <meshStandardMaterial color="#1c1d1f" metalness={0.15} roughness={0.82} />
      </mesh>
      {cradles.map(({ x, topY, halfSpan }) => {
        const legTop = topY - BEAM;
        const legH = legTop - (FLOOR + PLINTH_H);
        return (
          <group key={x} position={[x, 0, 0]}>
            <mesh position={[0, topY - BEAM / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[BEAM, BEAM, halfSpan * 2 + BEAM]} />
              <meshStandardMaterial {...STEEL} />
            </mesh>
            {[-1, 1].map((side) => (
              <group key={side} position={[0, 0, side * halfSpan]}>
                <mesh position={[0, legTop - legH / 2, 0]} castShadow receiveShadow>
                  <boxGeometry args={[BEAM, legH, BEAM]} />
                  <meshStandardMaterial {...STEEL} />
                </mesh>
                <mesh position={[0, FLOOR + PLINTH_H + 0.006, 0]} receiveShadow>
                  <boxGeometry args={[BEAM * 2.2, 0.012, BEAM * 2.2]} />
                  <meshStandardMaterial {...STEEL} />
                </mesh>
              </group>
            ))}
          </group>
        );
      })}
    </group>
  );
}
