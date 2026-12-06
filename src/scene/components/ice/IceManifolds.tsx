import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  createExhaustHeaderGeos,
  createIntakeRunnerGeos,
} from '../../geometry/manifoldCurves';

interface IceManifoldsProps {
  cylinderX: readonly number[];
  throttle: number;
}

export function IceManifolds({ cylinderX, throttle }: IceManifoldsProps) {
  const butterflyRef = useRef<THREE.Mesh>(null);

  const exhaustGeos = useMemo(() => createExhaustHeaderGeos(cylinderX), [cylinderX]);
  const intakeGeos = useMemo(() => createIntakeRunnerGeos(cylinderX), [cylinderX]);

  useEffect(() => () => exhaustGeos.forEach((g) => g.dispose()), [exhaustGeos]);
  useEffect(() => () => intakeGeos.forEach((g) => g.dispose()), [intakeGeos]);

  useFrame(() => {
    if (butterflyRef.current) {
      // Smoothly rotate brass throttle butterfly from 0 deg (closed) to 86 deg (WOT)
      const targetAngle = (Math.max(0, Math.min(1, throttle)) * 86 * Math.PI) / 180;
      butterflyRef.current.rotation.y += (targetAngle - butterflyRef.current.rotation.y) * 0.25;
    }
  });

  return (
    <group name="EngineManifolds">
      {/* 4-into-1 Swept Tubular Exhaust Headers (-Z side) */}
      <group name="ExhaustHeaders">
        <mesh position={[0, 0.72, -0.25]}>
          <boxGeometry args={[1.18, 0.11, 0.024]} />
          <meshStandardMaterial color="#64748b" metalness={0.85} roughness={0.3} />
        </mesh>
        {exhaustGeos.map((geo, idx) => (
          <mesh key={`ex-tube-${idx}`} geometry={geo} castShadow>
            <meshStandardMaterial color="#b68a62" metalness={0.86} roughness={0.26} />
          </mesh>
        ))}
        {/* 4-into-1 Collector Cone & Downstream Stub + O2 Sensor Bung */}
        <mesh position={[-0.44, 0.14, -0.44]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.055, 0.075, 0.28, 18]} />
          <meshStandardMaterial color="#9c7552" metalness={0.86} roughness={0.28} />
        </mesh>
        <mesh position={[-0.42, 0.22, -0.44]} rotation={[0, 0, -0.35]}>
          <cylinderGeometry args={[0.014, 0.014, 0.08, 10]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.22} />
        </mesh>
      </group>

      {/* Curved Cast Intake Manifold, Surge Plenum, Rosso Fuel Rail & Live Throttle Body (+Z side) */}
      <group name="IntakeManifold">
        <mesh position={[0, 0.72, 0.25]}>
          <boxGeometry args={[1.18, 0.11, 0.024]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.82} roughness={0.28} />
        </mesh>
        {intakeGeos.map((geo, idx) => (
          <mesh key={`in-tube-${idx}`} geometry={geo} castShadow>
            <meshStandardMaterial color="#b4bcc8" metalness={0.78} roughness={0.3} />
          </mesh>
        ))}

        {/* Tapered Cast Surge Plenum */}
        <mesh position={[0, 0.54, 0.49]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.095, 0.078, 1.14, 22]} />
          <meshStandardMaterial color="#9aa3b0" metalness={0.78} roughness={0.3} />
        </mesh>

        {/* Machined Aluminum Throttle Body, Velocity Bellmouth, TPS Housing & Live Brass Butterfly */}
        <group position={[0.64, 0.54, 0.49]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.082, 0.088, 0.16, 20, 1, true]} />
            <meshStandardMaterial
              color="#cbd5e1"
              metalness={0.88}
              roughness={0.22}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh position={[0.082, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.085, 0.012, 10, 22]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.18} />
          </mesh>
          {/* TPS sensor housing & throttle shaft */}
          <mesh position={[0, 0.098, 0]}>
            <boxGeometry args={[0.055, 0.045, 0.055]} />
            <meshStandardMaterial color="#262626" metalness={0.45} roughness={0.4} />
          </mesh>
          <mesh ref={butterflyRef} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.076, 0.076, 0.008, 20]} />
            <meshStandardMaterial color="#f6c445" metalness={0.92} roughness={0.2} />
          </mesh>
        </group>

        {/* Anodized Rosso Corsa Fuel Rail + 4 Fuel Injectors */}
        <mesh position={[0, 0.81, 0.34]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <boxGeometry args={[0.032, 1.12, 0.032]} />
          <meshStandardMaterial color="#da291c" metalness={0.68} roughness={0.26} />
        </mesh>
        {cylinderX.map((cx, idx) => (
          <mesh key={`inj-${idx}`} position={[cx, 0.77, 0.31]} rotation={[0.55, 0, 0]}>
            <cylinderGeometry args={[0.015, 0.012, 0.085, 10]} />
            <meshStandardMaterial color="#262626" metalness={0.5} roughness={0.38} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
