import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimState } from '../../types/powertrain';
import { computeVisualOmegas } from '../visualSpeed';
import { createSpurGearGeometry } from '../geometry/spurGear';
import { WheelAssembly } from './WheelAssembly';

interface DrivelineMeshProps {
  simStateRef: React.MutableRefObject<SimState>;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  exploded: boolean;
  gearRatio: number;
}

export function DrivelineMesh({
  simStateRef,
  timeScale,
  paused,
  cutaway,
  exploded,
  gearRatio,
}: DrivelineMeshProps) {
  const inAngleRef = useRef(0);
  const outGearAngleRef = useRef(0);
  const shaftAngleRef = useRef(0);
  const wheelAngleRef = useRef(0);

  const inputGearRef = useRef<THREE.Group>(null);
  const outputGearRef = useRef<THREE.Group>(null);
  const driveshaftRef = useRef<THREE.Group>(null);
  const shaftMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const diffRingRef = useRef<THREE.Group>(null);
  const halfShaftRef = useRef<THREE.Mesh>(null);
  const tractiveArrowRef = useRef<THREE.Group>(null);
  const resistArrowRef = useRef<THREE.Group>(null);

  // Tooth-locked meshing spur gears scaled by active gear ratio
  const gearSpec = useMemo(() => {
    const visualRatio = Math.max(0.7, Math.min(2.3, gearRatio));
    const centerDist = 0.4;
    const inputR = centerDist / (1 + visualRatio);
    const outputR = centerDist - inputR;
    const inputTeeth = Math.max(12, Math.min(34, Math.round(inputR * 96)));
    const outputTeeth = Math.max(12, Math.min(42, Math.round(inputTeeth * visualRatio)));
    return {
      inputR,
      outputR,
      inputTeeth,
      outputTeeth,
      spacingY: inputR + outputR + 0.015,
      inputGeo: createSpurGearGeometry(inputR, inputTeeth, 0.11, 0.042),
      outputGeo: createSpurGearGeometry(outputR, outputTeeth, 0.11, 0.042),
    };
  }, [gearRatio]);

  const diffRingGeo = useMemo(() => createSpurGearGeometry(0.18, 26, 0.05, 0.05), []);

  useEffect(() => {
    const { inputGeo, outputGeo } = gearSpec;
    return () => {
      inputGeo.dispose();
      outputGeo.dispose();
    };
  }, [gearSpec]);

  useEffect(() => () => diffRingGeo.dispose(), [diffRingGeo]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const s = simStateRef.current;
    const { engineVis, driveshaftVis, wheelVis } = computeVisualOmegas(
      s.engineOmegaRadS,
      s.gearRatio,
      s.wheelOmegaRadS,
      timeScale,
      paused,
    );

    const meshRatio = gearSpec.inputTeeth / gearSpec.outputTeeth;
    inAngleRef.current = (inAngleRef.current + engineVis * dt) % (Math.PI * 200);
    outGearAngleRef.current = (outGearAngleRef.current + engineVis * meshRatio * dt) % (Math.PI * 200);
    shaftAngleRef.current = (shaftAngleRef.current + driveshaftVis * dt) % (Math.PI * 200);
    wheelAngleRef.current = (wheelAngleRef.current + wheelVis * dt) % (Math.PI * 200);

    if (inputGearRef.current) inputGearRef.current.rotation.x = inAngleRef.current;
    if (outputGearRef.current) {
      outputGearRef.current.rotation.x = -(outGearAngleRef.current + Math.PI / gearSpec.outputTeeth);
    }
    if (driveshaftRef.current) driveshaftRef.current.rotation.x = shaftAngleRef.current;
    if (diffRingRef.current) diffRingRef.current.rotation.z = -wheelAngleRef.current;
    if (halfShaftRef.current) halfShaftRef.current.rotation.z = -wheelAngleRef.current;

    if (shaftMatRef.current) {
      const load = Math.min(1, s.wheelTorqueNm / 2400);
      shaftMatRef.current.emissiveIntensity = load * 0.45;
    }

    const fTractScale = Math.min(2.6, Math.max(0.12, Math.abs(s.forces.tractiveForceN) / 3200));
    const fResScale = Math.min(2.6, Math.max(0.12, Math.abs(s.forces.totalResistanceN) / 3200));
    if (tractiveArrowRef.current) {
      tractiveArrowRef.current.scale.set(fTractScale, 1, 1);
      tractiveArrowRef.current.visible = Math.abs(s.forces.tractiveForceN) > 5;
    }
    if (resistArrowRef.current) {
      resistArrowRef.current.scale.set(fResScale, 1, 1);
      resistArrowRef.current.visible = Math.abs(s.forces.totalResistanceN) > 5;
    }
  });

  const gearboxX = exploded ? 0.8 : 0.55;
  const shaftX = exploded ? -0.8 : -0.55;
  const axleX = exploded ? -2.5 : -1.75;

  return (
    <>
      {/* Tapered bellhousing + ribbed gearbox */}
      <group position={[gearboxX, 0.45, 0]}>
        <mesh position={[0.42, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.31, 0.24, 0.26, 20]} />
          <meshStandardMaterial
            color="#3f4654"
            metalness={0.78}
            roughness={0.32}
            transparent={cutaway}
            opacity={cutaway ? 0.22 : 0.9}
            depthWrite={!cutaway}
          />
        </mesh>
        <mesh position={[-0.04, -0.14, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.76, 0.78, 0.62]} />
          <meshStandardMaterial
            color="#2e333d"
            metalness={0.75}
            roughness={0.34}
            transparent={cutaway}
            opacity={cutaway ? 0.18 : 0.88}
            depthWrite={!cutaway}
          />
        </mesh>

        {/* Input spur gear */}
        <group ref={inputGearRef} position={[0, 0, 0]}>
          <mesh geometry={gearSpec.inputGeo} rotation={[0, Math.PI / 2, 0]} castShadow>
            <meshStandardMaterial color="#38bdf8" metalness={0.86} roughness={0.22} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.04, 0.04, 0.65, 16]} />
            <meshStandardMaterial color="#d4d4d8" metalness={0.9} roughness={0.2} />
          </mesh>
        </group>

        {/* Countershaft output spur gear */}
        <group ref={outputGearRef} position={[0, -gearSpec.spacingY, 0]}>
          <mesh geometry={gearSpec.outputGeo} rotation={[0, Math.PI / 2, 0]} castShadow>
            <meshStandardMaterial color="#f59e0b" metalness={0.86} roughness={0.22} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.04, 0.04, 0.65, 16]} />
            <meshStandardMaterial color="#a1a1aa" metalness={0.9} roughness={0.2} />
          </mesh>
        </group>
      </group>

      {/* Driveshaft with U-joint yokes + torque-load tint */}
      <group ref={driveshaftRef} position={[shaftX, 0.45, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.044, 0.044, 1.32, 18]} />
          <meshStandardMaterial
            ref={shaftMatRef}
            color="#cbd5e1"
            emissive="#f59e0b"
            emissiveIntensity={0}
            metalness={0.9}
            roughness={0.2}
          />
        </mesh>
        {[-0.64, 0.64].map((ux, idx) => (
          <mesh key={`ujoint-${idx}`} position={[ux, 0, 0]}>
            <boxGeometry args={[0.1, 0.13, 0.13]} />
            <meshStandardMaterial color="#52525b" metalness={0.88} roughness={0.25} />
          </mesh>
        ))}
        <mesh position={[0, 0.046, 0]}>
          <boxGeometry args={[1.15, 0.012, 0.025]} />
          <meshStandardMaterial color="#10b981" />
        </mesh>
      </group>

      {/* Bolted rear differential housing, ring gear, half-shafts & wheel assemblies */}
      <group position={[axleX, 0.45, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.25, 22, 22]} />
          <meshStandardMaterial
            color="#3f4654"
            metalness={0.8}
            roughness={0.3}
            transparent={cutaway}
            opacity={cutaway ? 0.25 : 0.94}
            depthWrite={!cutaway}
          />
        </mesh>
        <mesh position={[-0.22, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.19, 0.022, 10, 22]} />
          <meshStandardMaterial color="#71717a" metalness={0.85} roughness={0.28} />
        </mesh>
        <group ref={diffRingRef} position={[0, 0, 0.04]}>
          <mesh geometry={diffRingGeo}>
            <meshStandardMaterial color="#fbbf24" metalness={0.88} roughness={0.24} />
          </mesh>
        </group>

        {/* Rotating axle half-shafts */}
        <mesh ref={halfShaftRef} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.044, 0.044, 2.02, 18]} />
          <meshStandardMaterial color="#a1a1aa" metalness={0.9} roughness={0.22} />
        </mesh>

        <WheelAssembly zPos={1.0} wheelAngleRef={wheelAngleRef} />
        <WheelAssembly zPos={-1.0} wheelAngleRef={wheelAngleRef} />
      </group>

      {/* Tapered 3D force vectors (+X tractive, -X total resistance) */}
      <group ref={tractiveArrowRef} position={[axleX + 0.52, 1.24, 0]}>
        <mesh position={[0.48, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <cylinderGeometry args={[0.032, 0.042, 0.96, 14]} />
          <meshStandardMaterial color="#10b981" emissive="#059669" emissiveIntensity={0.55} />
        </mesh>
        <mesh position={[1.08, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <coneGeometry args={[0.105, 0.26, 16]} />
          <meshStandardMaterial color="#34d399" emissive="#10b981" emissiveIntensity={0.65} />
        </mesh>
      </group>

      <group ref={resistArrowRef} position={[axleX - 0.52, 1.24, 0]}>
        <mesh position={[-0.48, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.032, 0.042, 0.96, 14]} />
          <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={0.55} />
        </mesh>
        <mesh position={[-1.08, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <coneGeometry args={[0.105, 0.26, 16]} />
          <meshStandardMaterial color="#f87171" emissive="#ef4444" emissiveIntensity={0.65} />
        </mesh>
      </group>
    </>
  );
}
