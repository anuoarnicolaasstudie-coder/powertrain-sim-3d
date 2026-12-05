import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimState } from '../../types/powertrain';
import { POWERTRAIN_Y, computeVisualOmegas } from '../visualSpeed';

interface EvMotorMeshProps {
  simStateRef: React.MutableRefObject<SimState>;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  positionX: number;
  peakTorqueNm: number;
}

const HAIRPIN_ANGLES = Array.from({ length: 18 }, (_, i) => (i * Math.PI * 2) / 18);
const MAGNET_POLES = [0, 1, 2, 3, 4, 5].map((i) => (i * Math.PI) / 3);

export function EvMotorMesh({
  simStateRef,
  timeScale,
  paused,
  cutaway,
  positionX,
  peakTorqueNm,
}: EvMotorMeshProps) {
  const rotorAngleRef = useRef(0);
  const rotorGroupRef = useRef<THREE.Group>(null);
  const rotorMatRef = useRef<THREE.MeshStandardMaterial>(null);

  // Twin HV orange bus cables linking top inverter box to stator terminal glands
  const hvCableGeos = useMemo(() => {
    const c1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.32, 0.47, 0.14),
      new THREE.Vector3(0.44, 0.42, 0.28),
      new THREE.Vector3(0.34, 0.24, 0.42),
      new THREE.Vector3(0.19, 0.14, 0.40),
    ]);
    const c2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.32, 0.47, -0.14),
      new THREE.Vector3(0.44, 0.42, -0.28),
      new THREE.Vector3(0.34, 0.24, -0.42),
      new THREE.Vector3(0.19, 0.14, -0.40),
    ]);
    return [new THREE.TubeGeometry(c1, 20, 0.024, 10, false), new THREE.TubeGeometry(c2, 20, 0.024, 10, false)];
  }, []);

  useEffect(() => () => hvCableGeos.forEach((g) => g.dispose()), [hvCableGeos]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const s = simStateRef.current;
    const { engineVis } = computeVisualOmegas(
      s.engineOmegaRadS,
      s.gearRatio,
      s.wheelOmegaRadS,
      timeScale,
      paused,
    );

    rotorAngleRef.current = (rotorAngleRef.current + engineVis * dt) % (Math.PI * 200);
    if (rotorGroupRef.current) {
      rotorGroupRef.current.rotation.x = rotorAngleRef.current;
    }

    if (rotorMatRef.current) {
      const loadRatio = Math.min(1, s.engineTorqueNm / Math.max(1, peakTorqueNm));
      rotorMatRef.current.emissive.setHSL(0.54 - loadRatio * 0.46, 0.92, 0.48);
      rotorMatRef.current.emissiveIntensity = 0.28 + loadRatio * 1.4;
    }
  });

  return (
    <group name="EvMotor" position={[positionX, POWERTRAIN_Y, 0]}>
      {/* Ribbed cast stator housing */}
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[0.38, 0.38, 1.0, 32]} />
        <meshStandardMaterial
          color="#525b6a"
          metalness={0.78}
          roughness={0.28}
          transparent={cutaway}
          opacity={cutaway ? 0.24 : 0.94}
          depthWrite={!cutaway}
        />
      </mesh>

      {/* Radial cooling fins */}
      {[-0.38, -0.25, -0.12, 0, 0.12, 0.25, 0.38].map((fx, idx) => (
        <mesh key={`fin-${idx}`} position={[fx, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.425, 0.425, 0.022, 32]} />
          <meshStandardMaterial
            color="#3f4654"
            metalness={0.84}
            roughness={0.28}
            transparent={cutaway}
            opacity={cutaway ? 0.3 : 0.92}
          />
        </mesh>
      ))}

      {/* Lower mounting brackets + grounded dyno pedestal flush on y = 0 */}
      {[-0.28, 0.28].map((bx, idx) => (
        <mesh key={`mount-${idx}`} position={[bx, -0.52, 0]} receiveShadow>
          <boxGeometry args={[0.14, 0.3, 0.62]} />
          <meshStandardMaterial color="#2a2f3a" metalness={0.72} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, -POWERTRAIN_Y + 0.015, 0]} receiveShadow>
        <boxGeometry args={[0.96, 0.03, 0.74]} />
        <meshStandardMaterial color="#1f242d" metalness={0.68} roughness={0.44} />
      </mesh>
      {/* Front stator end-bell cap (+X face) */}
      <mesh position={[0.51, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.37, 0.32, 0.06, 28]} />
        <meshStandardMaterial color="#525b6a" metalness={0.8} roughness={0.3} />
      </mesh>

      {/* Top-mounted power electronics inverter module */}
      <group position={[0, 0.5, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.66, 0.2, 0.44]} />
          <meshStandardMaterial color="#3f4654" metalness={0.84} roughness={0.26} />
        </mesh>
        {[-0.24, -0.12, 0, 0.12, 0.24].map((rx, idx) => (
          <mesh key={`inv-rib-${idx}`} position={[rx, 0.11, 0]}>
            <boxGeometry args={[0.025, 0.024, 0.4]} />
            <meshStandardMaterial color="#71717a" metalness={0.88} roughness={0.22} />
          </mesh>
        ))}
        {/* HV orange warning badge */}
        <mesh position={[0, 0.105, 0.16]}>
          <boxGeometry args={[0.18, 0.01, 0.05]} />
          <meshStandardMaterial color="#f97316" roughness={0.35} />
        </mesh>
      </group>

      {/* Twin HV orange bus cables + machined connector glands at inverter & stator */}
      {hvCableGeos.map((geo, idx) => (
        <mesh key={`hv-${idx}`} geometry={geo} castShadow>
          <meshStandardMaterial color="#f97316" metalness={0.2} roughness={0.38} />
        </mesh>
      ))}
      {[-1, 1].map((sign, idx) => (
        <group key={`gland-${idx}`}>
          {/* Inverter exit gland */}
          <mesh position={[0.32, 0.47, sign * 0.14]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.036, 0.036, 0.08, 12]} />
            <meshStandardMaterial color="#52525b" metalness={0.85} roughness={0.28} />
          </mesh>
          {/* Symmetrical protruding stator terminal gland between cooling fins */}
          <mesh position={[0.19, 0.14, sign * 0.40]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.042, 0.042, 0.09, 14]} />
            <meshStandardMaterial color="#64748b" metalness={0.85} roughness={0.26} />
          </mesh>
        </group>
      ))}

      {/* Segmented copper hairpin end-windings */}
      {[-0.45, 0.45].map((wx, endIdx) => (
        <group key={`hairpin-end-${endIdx}`} position={[wx, 0, 0]}>
          {HAIRPIN_ANGLES.map((a, segIdx) => (
            <mesh
              key={`hp-${segIdx}`}
              position={[0, 0.285 * Math.cos(a), 0.285 * Math.sin(a)]}
              rotation={[a + 0.35, 0, 0.2]}
            >
              <boxGeometry args={[0.08, 0.026, 0.048]} />
              <meshStandardMaterial color="#d97706" metalness={0.9} roughness={0.22} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Spinning IPM laminated rotor core with V-shaped magnet poles */}
      <group ref={rotorGroupRef}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.215, 0.215, 0.84, 28]} />
          <meshStandardMaterial
            ref={rotorMatRef}
            color="#0ea5e9"
            emissive="#0284c7"
            emissiveIntensity={0.45}
            metalness={0.82}
            roughness={0.22}
          />
        </mesh>

        {MAGNET_POLES.map((a, idx) => (
          <group key={`pole-${idx}`} rotation={[a, 0, 0]}>
            <mesh position={[0, 0.21, 0.028]} rotation={[0.4, 0, 0]}>
              <boxGeometry args={[0.8, 0.018, 0.045]} />
              <meshStandardMaterial color="#f8fafc" metalness={0.9} roughness={0.18} />
            </mesh>
            <mesh position={[0, 0.21, -0.028]} rotation={[-0.4, 0, 0]}>
              <boxGeometry args={[0.8, 0.018, 0.045]} />
              <meshStandardMaterial color="#f8fafc" metalness={0.9} roughness={0.18} />
            </mesh>
          </group>
        ))}

        {/* Rotor output shaft */}
        <mesh position={[-0.62, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.055, 0.055, 0.48, 18]} />
          <meshStandardMaterial color="#d4d4d8" metalness={0.92} roughness={0.18} />
        </mesh>
      </group>
    </group>
  );
}
