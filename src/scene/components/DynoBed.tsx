import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { POWERTRAIN_Y, ROLLER_R, TIRE_OUTER_R } from '../visualSpeed';

interface DynoBedProps {
  wheelAngleRef: React.MutableRefObject<number>;
}

const ROLLER_DX = 0.18;
const ROLLER_DIST = TIRE_OUTER_R + ROLLER_R;
const ROLLER_LOCAL_Y = -Math.sqrt(ROLLER_DIST * ROLLER_DIST - ROLLER_DX * ROLLER_DX);
const BED_BASE_H = 0.032;
const BED_BASE_LOCAL_Y = -POWERTRAIN_Y + BED_BASE_H * 0.5;
const STANCHION_H = ROLLER_LOCAL_Y - (BED_BASE_LOCAL_Y + BED_BASE_H * 0.5);
const ROLLER_GROOVES = [0, 1, 2, 3, 4, 5].map((i) => (i * Math.PI) / 3);
const WHEEL_Z_POSITIONS = [-1.0, 1.0] as const;

function RollerUnit({
  xPos,
  spinRef,
}: {
  xPos: number;
  spinRef: React.MutableRefObject<THREE.Group | null>;
}) {
  return (
    <group ref={spinRef} position={[xPos, ROLLER_LOCAL_Y, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[ROLLER_R, ROLLER_R, 0.36, 24]} />
        <meshStandardMaterial color="#4b5563" metalness={0.86} roughness={0.26} />
      </mesh>
      {ROLLER_GROOVES.map((angle, idx) => (
        <mesh
          key={`gr-${idx}`}
          position={[(ROLLER_R + 0.002) * Math.cos(angle), (ROLLER_R + 0.002) * Math.sin(angle), 0]}
          rotation={[0, 0, angle]}
        >
          <boxGeometry args={[0.008, 0.014, 0.34]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.84} roughness={0.22} />
        </mesh>
      ))}
    </group>
  );
}

function WheelRollerBay({
  zPos,
  frontRef,
  rearRef,
}: {
  zPos: number;
  frontRef: React.MutableRefObject<THREE.Group | null>;
  rearRef: React.MutableRefObject<THREE.Group | null>;
}) {
  return (
    <group position={[0, 0, zPos]}>
      {/* Grounded recessed dyno bay steel base flush on y = 0 */}
      <mesh position={[0, BED_BASE_LOCAL_Y, 0]} receiveShadow>
        <boxGeometry args={[0.76, BED_BASE_H, 0.5]} />
        <meshStandardMaterial color="#1e1e1e" metalness={0.68} roughness={0.44} />
      </mesh>
      {/* Safety-trimmed outer side curbs & bearing pillow blocks */}
      {[-0.21, 0.21].map((sz, idx) => (
        <group key={`rail-${idx}`} position={[0, 0, sz]}>
          <mesh
            position={[0, BED_BASE_LOCAL_Y + BED_BASE_H * 0.5 + STANCHION_H * 0.5, 0]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.64, STANCHION_H + 0.04, 0.045]} />
            <meshStandardMaterial color="#2c3038" metalness={0.78} roughness={0.36} />
          </mesh>
          <mesh position={[0, BED_BASE_LOCAL_Y + BED_BASE_H * 0.5 + STANCHION_H + 0.022, 0]}>
            <boxGeometry args={[0.64, 0.008, 0.048]} />
            <meshStandardMaterial color="#da291c" metalness={0.42} roughness={0.38} />
          </mesh>
        </group>
      ))}
      {/* Front & rear tangent knurled rollers cradling the tire */}
      <RollerUnit xPos={ROLLER_DX} spinRef={frontRef} />
      <RollerUnit xPos={-ROLLER_DX} spinRef={rearRef} />
    </group>
  );
}

export function DynoBed({ wheelAngleRef }: DynoBedProps) {
  const rollerLFrontRef = useRef<THREE.Group | null>(null);
  const rollerLRearRef = useRef<THREE.Group | null>(null);
  const rollerRFrontRef = useRef<THREE.Group | null>(null);
  const rollerRRearRef = useRef<THREE.Group | null>(null);

  useFrame(() => {
    const rollerAngle = wheelAngleRef.current * (TIRE_OUTER_R / ROLLER_R);
    if (rollerLFrontRef.current) rollerLFrontRef.current.rotation.z = rollerAngle;
    if (rollerLRearRef.current) rollerLRearRef.current.rotation.z = rollerAngle;
    if (rollerRFrontRef.current) rollerRFrontRef.current.rotation.z = rollerAngle;
    if (rollerRRearRef.current) rollerRRearRef.current.rotation.z = rollerAngle;
  });

  return (
    <group name="ChassisDynoBed">
      {/* Cross-pit steel tie plate linking left & right roller bays flush on y = 0 */}
      <mesh position={[0, BED_BASE_LOCAL_Y, 0]} receiveShadow>
        <boxGeometry args={[0.62, BED_BASE_H, 1.52]} />
        <meshStandardMaterial color="#202020" metalness={0.7} roughness={0.42} />
      </mesh>
      {/* Synchronizing cross-shaft linking L & R twin roller drums */}
      {[-ROLLER_DX, ROLLER_DX].map((rx, idx) => (
        <mesh key={`sync-${idx}`} position={[rx, ROLLER_LOCAL_Y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.024, 0.024, 1.62, 14]} />
          <meshStandardMaterial color="#596270" metalness={0.88} roughness={0.25} />
        </mesh>
      ))}
      <WheelRollerBay zPos={WHEEL_Z_POSITIONS[0]} frontRef={rollerLFrontRef} rearRef={rollerLRearRef} />
      <WheelRollerBay zPos={WHEEL_Z_POSITIONS[1]} frontRef={rollerRFrontRef} rearRef={rollerRRearRef} />
    </group>
  );
}
