import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import * as THREE from 'three';

interface StatorFluxFieldProps {
  radius: number;
  length: number;
  poles?: number;
}

export interface StatorFluxFieldHandle {
  update: (rotorAngle: number, torqueNm: number, peakTorqueNm: number) => void;
}

const DRIVE_LOW = new THREE.Color('#7dd3fc');
const DRIVE_HIGH = new THREE.Color('#f59e0b');
const REGEN_COLOR = new THREE.Color('#4c98b9');
/** Current lead of the stator field over the magnet axis at peak torque (electrical radians, MTPA region). */
const MAX_TORQUE_ANGLE = 0.7;

function createFluxMaterial(poles: number, length: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'airGapFlux',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTint: { value: DRIVE_LOW.clone() },
      uLevel: { value: 0 },
      uPolePairs: { value: poles / 2 },
      uHalfLength: { value: length / 2 },
    },
    vertexShader: `
      varying float vAngle;
      varying float vAxial;
      void main() {
        vAngle = atan(position.z, position.x);
        vAxial = position.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uTint;
      uniform float uLevel;
      uniform float uPolePairs;
      uniform float uHalfLength;
      varying float vAngle;
      varying float vAxial;
      void main() {
        float wave = cos(vAngle * uPolePairs);
        float edge = smoothstep(1.0, 0.86, abs(vAxial) / uHalfLength);
        gl_FragColor = vec4(uTint, wave * wave * edge * uLevel);
      }`,
  });
}

/**
 * Air-gap flux density of the rotating stator field: one lobe per pole on a thin shell between rotor and
 * stator, locked to the rotor (synchronous machine) and leading it by the torque angle.
 */
export const StatorFluxField = forwardRef<StatorFluxFieldHandle, StatorFluxFieldProps>(
  ({ radius, length, poles = 8 }, ref) => {
    const groupRef = useRef<THREE.Group>(null);
    const material = useMemo(() => createFluxMaterial(poles, length), [poles, length]);

    useImperativeHandle(
      ref,
      () => ({
        update(rotorAngle: number, torqueNm: number, peakTorqueNm: number) {
          const signedLoad = Math.max(-1, Math.min(1, torqueNm / Math.max(1, peakTorqueNm)));
          const load = Math.abs(signedLoad);
          if (groupRef.current) {
            groupRef.current.rotation.x = rotorAngle - (signedLoad * MAX_TORQUE_ANGLE) / (poles / 2);
          }
          const tint = material.uniforms.uTint.value as THREE.Color;
          if (torqueNm < -5) tint.copy(REGEN_COLOR);
          else tint.copy(DRIVE_LOW).lerp(DRIVE_HIGH, load * 0.8);
          material.uniforms.uLevel.value = 0.05 + load * 0.5;
        },
      }),
      [material, poles],
    );

    return (
      <group ref={groupRef} name="StatorFluxGlow">
        <mesh rotation={[0, 0, Math.PI / 2]} material={material} raycast={() => null}>
          <cylinderGeometry args={[radius, radius, length, 96, 1, true]} />
        </mesh>
      </group>
    );
  },
);

StatorFluxField.displayName = 'StatorFluxField';
