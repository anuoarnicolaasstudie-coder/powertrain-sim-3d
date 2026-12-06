import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createSpurGearGeometry } from '../../geometry/spurGear';
import { createTimingBeltGeometry } from '../../geometry/engineParts';

interface IceTimingDriveProps {
  crankPhaseRef: React.MutableRefObject<number>;
}

const FRONT_X = 0.72;
const CAM_Y = 0.88;
const CAM_Z = 0.13;

export function IceTimingDrive({ crankPhaseRef }: IceTimingDriveProps) {
  const crankSprocketRef = useRef<THREE.Mesh>(null);
  const inCamSprocketRef = useRef<THREE.Mesh>(null);
  const exCamSprocketRef = useRef<THREE.Mesh>(null);
  const altPulleyRef = useRef<THREE.Mesh>(null);

  const geos = useMemo(
    () => ({
      crankSprocket: createSpurGearGeometry(0.085, 18, 0.044, 0.032),
      camSprocket: createSpurGearGeometry(0.112, 36, 0.04, 0.026),
      belt: createTimingBeltGeometry(0.088, CAM_Y, CAM_Z, 0.114, 0.036),
    }),
    [],
  );

  useEffect(
    () => () => {
      geos.crankSprocket.dispose();
      geos.camSprocket.dispose();
      geos.belt.dispose();
    },
    [geos],
  );

  useFrame(() => {
    const theta = crankPhaseRef.current;
    if (crankSprocketRef.current) crankSprocketRef.current.rotation.x = theta;
    if (inCamSprocketRef.current) inCamSprocketRef.current.rotation.x = theta * 0.5;
    if (exCamSprocketRef.current) exCamSprocketRef.current.rotation.x = theta * 0.5;
    if (altPulleyRef.current) altPulleyRef.current.rotation.x = theta * 2.0;
  });

  return (
    <group name="TimingDrive">
      {/* Toothed Crank Timing Sprocket (18T, 1x crank speed) */}
      <mesh
        ref={crankSprocketRef}
        geometry={geos.crankSprocket}
        position={[FRONT_X, 0, 0]}
        rotation={[0, Math.PI / 2, 0]}
        castShadow
      >
        <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.22} />
      </mesh>

      {/* Twin Anodized Camshaft Sprockets (36T, exact 0.5x crank speed) */}
      <mesh
        ref={inCamSprocketRef}
        geometry={geos.camSprocket}
        position={[FRONT_X, CAM_Y, CAM_Z]}
        rotation={[0, Math.PI / 2, 0]}
        castShadow
      >
        <meshStandardMaterial color="#4c98b9" metalness={0.86} roughness={0.22} />
      </mesh>
      <mesh
        ref={exCamSprocketRef}
        geometry={geos.camSprocket}
        position={[FRONT_X, CAM_Y, -CAM_Z]}
        rotation={[0, Math.PI / 2, 0]}
        castShadow
      >
        <meshStandardMaterial color="#da291c" metalness={0.78} roughness={0.26} />
      </mesh>

      {/* Continuous Closed-Loop Extruded Timing Belt */}
      <mesh
        geometry={geos.belt}
        position={[FRONT_X, 0, 0]}
        rotation={[0, -Math.PI / 2, 0]}
        castShadow
      >
        <meshStandardMaterial color="#2a2d34" roughness={0.85} metalness={0.14} />
      </mesh>

      {/* Idler & Spring-Tensioner Rollers */}
      {[-0.14, 0.14].map((tz, idx) => (
        <mesh
          key={`tensioner-${idx}`}
          position={[FRONT_X, 0.44, tz]}
          rotation={[0, 0, Math.PI / 2]}
        >
          <cylinderGeometry args={[0.042, 0.042, 0.044, 18]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.24} />
        </mesh>
      ))}

      {/* Side-Mounted Alternator (+Z lower front) with Cooling Vents & Pulley */}
      <group position={[0.52, 0.08, 0.42]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.115, 0.115, 0.22, 20]} />
          <meshStandardMaterial color="#8b95a5" metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.117, 0.117, 0.07, 20]} />
          <meshStandardMaterial color="#b86b2b" metalness={0.86} roughness={0.26} />
        </mesh>
        <mesh
          ref={altPulleyRef}
          position={[0.15, 0, 0]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
        >
          <cylinderGeometry args={[0.052, 0.052, 0.04, 16]} />
          <meshStandardMaterial color="#383e48" metalness={0.85} roughness={0.28} />
        </mesh>
      </group>
    </group>
  );
}
