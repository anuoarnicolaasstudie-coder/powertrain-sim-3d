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

const HAIRPIN_ANGLES = Array.from({ length: 24 }, (_, i) => (i * Math.PI * 2) / 24);
const MAGNET_POLES = [0, 1, 2, 3, 4, 5].map((i) => (i * Math.PI) / 3);
const BOLT_ANGLES = Array.from({ length: 8 }, (_, i) => (i * Math.PI * 2) / 8);

export function EvMotorMesh({
  simStateRef, timeScale, paused, cutaway, positionX, peakTorqueNm,
}: EvMotorMeshProps) {
  const rotorAngleRef = useRef(0);
  const rotorGroupRef = useRef<THREE.Group>(null);
  const rotorMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const hvCableGeos = useMemo(() => {
    const c1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.32, 0.49, 0.14),
      new THREE.Vector3(0.45, 0.43, 0.28),
      new THREE.Vector3(0.34, 0.24, 0.42),
      new THREE.Vector3(0.19, 0.14, 0.4),
    ]);
    const c2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.32, 0.49, -0.14),
      new THREE.Vector3(0.45, 0.43, -0.28),
      new THREE.Vector3(0.34, 0.24, -0.42),
      new THREE.Vector3(0.19, 0.14, -0.4),
    ]);
    return [
      new THREE.TubeGeometry(c1, 22, 0.024, 10, false),
      new THREE.TubeGeometry(c2, 22, 0.024, 10, false),
    ];
  }, []);

  useEffect(() => () => hvCableGeos.forEach((g) => g.dispose()), [hvCableGeos]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const s = simStateRef.current;
    const { engineVis } = computeVisualOmegas(
      s.engineOmegaRadS, s.gearRatio, s.wheelOmegaRadS, timeScale, paused,
    );

    rotorAngleRef.current = (rotorAngleRef.current + engineVis * dt) % (Math.PI * 200);
    if (rotorGroupRef.current) rotorGroupRef.current.rotation.x = rotorAngleRef.current;

    if (rotorMatRef.current) {
      const loadRatio = Math.min(1, Math.abs(s.engineTorqueNm) / Math.max(1, peakTorqueNm));
      rotorMatRef.current.emissive.setHSL(0.55 - loadRatio * 0.47, 0.9, 0.46);
      rotorMatRef.current.emissiveIntensity = 0.28 + loadRatio * 1.4;
    }
  });

  return (
    <group name="EvMotor" position={[positionX, POWERTRAIN_Y, 0]}>
      {/* Ribbed Die-Cast Stator Barrel */}
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[0.38, 0.38, 1.0, 32]} />
        <meshStandardMaterial
          color="#5c6675"
          metalness={0.78}
          roughness={0.28}
          transparent={cutaway}
          opacity={cutaway ? 0.2 : 0.94}
          depthWrite={!cutaway}
        />
      </mesh>
      {[-0.38, -0.25, -0.12, 0, 0.12, 0.25, 0.38].map((fx, idx) => (
        <mesh key={`fin-${idx}`} position={[fx, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.425, 0.425, 0.02, 32]} />
          <meshStandardMaterial
            color="#4b5563"
            metalness={0.82}
            roughness={0.28}
            transparent={cutaway}
            opacity={cutaway ? 0.26 : 0.94}
          />
        </mesh>
      ))}

      {/* Bolted Front & Rear Cast End-Bells */}
      {[-0.51, 0.51].map((ex, eIdx) => (
        <group key={`endbell-${eIdx}`} position={[ex, 0, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.37, 0.33, 0.06, 28]} />
            <meshStandardMaterial
              color="#6b7280"
              metalness={0.8}
              roughness={0.28}
              transparent={cutaway && eIdx === 0}
              opacity={cutaway && eIdx === 0 ? 0.35 : 0.96}
            />
          </mesh>
          {BOLT_ANGLES.map((a, bIdx) => (
            <mesh
              key={`ebolt-${bIdx}`}
              position={[eIdx === 1 ? 0.032 : -0.032, 0.31 * Math.cos(a), 0.31 * Math.sin(a)]}
              rotation={[0, 0, Math.PI / 2]}
            >
              <cylinderGeometry args={[0.012, 0.012, 0.02, 6]} />
              <meshStandardMaterial color="#d4d8e0" metalness={0.9} roughness={0.2} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Grounded Dyno Pedestal */}
      {[-0.28, 0.28].map((bx, idx) => (
        <mesh key={`mount-${idx}`} position={[bx, -0.52, 0]} receiveShadow>
          <boxGeometry args={[0.14, 0.3, 0.62]} />
          <meshStandardMaterial color="#2a2f3a" metalness={0.72} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, -POWERTRAIN_Y + 0.015, 0]} receiveShadow>
        <boxGeometry args={[0.96, 0.03, 0.74]} />
        <meshStandardMaterial color="#202020" metalness={0.68} roughness={0.44} />
      </mesh>

      {/* Cutaway Top Power Inverter (revealing DC-link capacitors, IGBT brick & copper busbars) */}
      <group position={[0, 0.52, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.7, 0.22, 0.46]} />
          <meshStandardMaterial
            color="#4b5563"
            metalness={0.8}
            roughness={0.28}
            transparent={cutaway}
            opacity={cutaway ? 0.28 : 0.96}
            depthWrite={!cutaway}
          />
        </mesh>
        {/* Internal IGBT Power Brick, 3 DC-Link Capacitors & Copper Busbars */}
        <mesh position={[-0.14, -0.02, 0]}>
          <boxGeometry args={[0.26, 0.08, 0.28]} />
          <meshStandardMaterial color="#202020" metalness={0.5} roughness={0.35} />
        </mesh>
        {[-0.12, 0, 0.12].map((cz, idx) => (
          <mesh key={`cap-${idx}`} position={[0.16, -0.01, cz]}>
            <cylinderGeometry args={[0.045, 0.045, 0.13, 16]} />
            <meshStandardMaterial color="#4c98b9" metalness={0.7} roughness={0.26} />
          </mesh>
        ))}
        {[-0.08, 0, 0.08].map((bz, idx) => (
          <mesh key={`bus-${idx}`} position={[0.08, 0.055, bz]}>
            <boxGeometry args={[0.56, 0.012, 0.026]} />
            <meshStandardMaterial color="#d97706" metalness={0.92} roughness={0.2} />
          </mesh>
        ))}
        {/* HV Orange Warning Plate */}
        <mesh position={[0, 0.115, 0.16]}>
          <boxGeometry args={[0.2, 0.01, 0.05]} />
          <meshStandardMaterial color="#f97316" roughness={0.35} />
        </mesh>
      </group>

      {/* Twin HV Orange Bus Cables + Symmetrical Hex Glands */}
      {hvCableGeos.map((geo, idx) => (
        <mesh key={`hv-${idx}`} geometry={geo} castShadow>
          <meshStandardMaterial color="#f97316" metalness={0.2} roughness={0.38} />
        </mesh>
      ))}
      {[-1, 1].map((sign, idx) => (
        <group key={`gland-${idx}`}>
          {/* Inverter exit hex gland seated flush on inverter +X wall (x = 0.35) */}
          <mesh position={[0.35, 0.49, sign * 0.14]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.036, 0.036, 0.07, 6]} />
            <meshStandardMaterial color="#71717a" metalness={0.88} roughness={0.24} />
          </mesh>
          {/* Stator terminal gland seated flush on stator outer barrel (z = +-0.39) */}
          <mesh position={[0.19, 0.14, sign * 0.39]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.042, 0.042, 0.08, 6]} />
            <meshStandardMaterial color="#71717a" metalness={0.88} roughness={0.24} />
          </mesh>
        </group>
      ))}

      {/* 24-Slot Laminated Stator Core & Dense Copper Hairpin End-Windings */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.32, 0.32, 0.72, 28, 1, true]} />
        <meshStandardMaterial
          color="#383e48"
          metalness={0.85}
          roughness={0.32}
          side={THREE.DoubleSide}
          transparent={cutaway}
          opacity={cutaway ? 0.38 : 0.9}
        />
      </mesh>
      {[-0.43, 0.43].map((wx, endIdx) => (
        <group key={`hp-end-${endIdx}`} position={[wx, 0, 0]}>
          {HAIRPIN_ANGLES.map((a, segIdx) => (
            <mesh
              key={`hp-${segIdx}`}
              position={[0, 0.285 * Math.cos(a), 0.285 * Math.sin(a)]}
              rotation={[a + 0.32, 0, 0.22]}
            >
              <boxGeometry args={[0.085, 0.022, 0.04]} />
              <meshStandardMaterial color="#d97706" metalness={0.92} roughness={0.2} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Spinning Dual-V IPM Laminated Rotor Core */}
      <group ref={rotorGroupRef} name="Rotor">
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.215, 0.215, 0.84, 28]} />
          <meshStandardMaterial
            ref={rotorMatRef}
            color="#4c98b9"
            emissive="#2c6b86"
            emissiveIntensity={0.45}
            metalness={0.84}
            roughness={0.22}
          />
        </mesh>
        {MAGNET_POLES.map((a, idx) => (
          <group key={`pole-${idx}`} rotation={[a, 0, 0]}>
            <mesh position={[0, 0.21, 0.028]} rotation={[0.42, 0, 0]}>
              <boxGeometry args={[0.8, 0.018, 0.045]} />
              <meshStandardMaterial color="#f8fafc" metalness={0.92} roughness={0.16} />
            </mesh>
            <mesh position={[0, 0.21, -0.028]} rotation={[-0.42, 0, 0]}>
              <boxGeometry args={[0.8, 0.018, 0.045]} />
              <meshStandardMaterial color="#f8fafc" metalness={0.92} roughness={0.16} />
            </mesh>
          </group>
        ))}
        <mesh position={[-0.62, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.055, 0.055, 0.48, 18]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.18} />
        </mesh>
      </group>
    </group>
  );
}
