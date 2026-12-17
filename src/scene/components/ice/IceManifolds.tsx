import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { STUDIO_PBR } from '../../materials/pbrPalette';
import { applyExhaustHeatTint } from '../../materials/materialTuning';
import {
  createExhaustHeaderGeos,
  createIntakeRunnerGeos,
} from '../../geometry/manifoldCurves';

interface IceManifoldsProps {
  cylinderX: readonly number[];
  throttle: number;
  coreTempC?: number;
  loadRatio?: number;
}

export function IceManifolds({
  cylinderX,
  throttle,
  coreTempC = 92,
  loadRatio = 0.25,
}: IceManifoldsProps) {
  const butterflyRef = useRef<THREE.Mesh>(null);
  const headerMatRefs = useRef<(THREE.MeshStandardMaterial | null)[]>([]);

  const exhaustGeos = useMemo(() => createExhaustHeaderGeos(cylinderX), [cylinderX]);
  const intakeGeos = useMemo(() => createIntakeRunnerGeos(cylinderX), [cylinderX]);

  useEffect(() => () => exhaustGeos.forEach((g) => g.dispose()), [exhaustGeos]);
  useEffect(() => () => intakeGeos.forEach((g) => g.dispose()), [intakeGeos]);

  useFrame(() => {
    if (butterflyRef.current) {
      const targetAngle = (Math.max(0, Math.min(1, throttle)) * 86 * Math.PI) / 180;
      butterflyRef.current.rotation.y += (targetAngle - butterflyRef.current.rotation.y) * 0.25;
    }
    headerMatRefs.current.forEach((mat) => {
      if (mat) applyExhaustHeatTint(mat, coreTempC, loadRatio);
    });
  });

  return (
    <group name="EngineManifolds">
      {/* 4-into-1 Swept Tubular Titanium Exhaust Headers (-Z side) */}
      <group name="ExhaustHeader">
        <mesh position={[0, 0.72, -0.25]}>
          <boxGeometry args={[1.18, 0.11, 0.024]} />
          <meshStandardMaterial
            color={STUDIO_PBR.forgedSteel.color}
            metalness={STUDIO_PBR.forgedSteel.metalness}
            roughness={STUDIO_PBR.forgedSteel.roughness}
          />
        </mesh>
        {exhaustGeos.map((geo, idx) => (
          <mesh key={`ex-tube-${idx}`} geometry={geo} castShadow>
            <meshStandardMaterial
              ref={(el) => {
                headerMatRefs.current[idx] = el;
              }}
              color={STUDIO_PBR.titaniumHeader.color}
              metalness={STUDIO_PBR.titaniumHeader.metalness}
              roughness={STUDIO_PBR.titaniumHeader.roughness}
            />
          </mesh>
        ))}
        <mesh position={[-0.44, 0.14, -0.44]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.055, 0.075, 0.28, 18]} />
          <meshStandardMaterial
            ref={(el) => {
              headerMatRefs.current[exhaustGeos.length] = el;
            }}
            color={STUDIO_PBR.titaniumHeader.color}
            metalness={STUDIO_PBR.titaniumHeader.metalness}
            roughness={STUDIO_PBR.titaniumHeader.roughness}
          />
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
          <meshStandardMaterial
            color={STUDIO_PBR.cncBillet.color}
            metalness={STUDIO_PBR.cncBillet.metalness}
            roughness={STUDIO_PBR.cncBillet.roughness}
          />
        </mesh>
        {intakeGeos.map((geo, idx) => (
          <mesh key={`in-tube-${idx}`} geometry={geo} castShadow>
            <meshStandardMaterial
              color={STUDIO_PBR.castAluminum.color}
              metalness={STUDIO_PBR.castAluminum.metalness}
              roughness={STUDIO_PBR.castAluminum.roughness}
            />
          </mesh>
        ))}
        <mesh position={[0, 0.54, 0.49]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.095, 0.078, 1.14, 22]} />
          <meshStandardMaterial
            color={STUDIO_PBR.castAluminum.color}
            metalness={STUDIO_PBR.castAluminum.metalness}
            roughness={STUDIO_PBR.castAluminum.roughness}
          />
        </mesh>

        <group name="ThrottlePlate" position={[0.64, 0.54, 0.49]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.082, 0.088, 0.16, 20, 1, true]} />
            <meshStandardMaterial
              color={STUDIO_PBR.cncBillet.color}
              metalness={STUDIO_PBR.cncBillet.metalness}
              roughness={STUDIO_PBR.cncBillet.roughness}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh position={[0.082, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.085, 0.012, 10, 22]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.18} />
          </mesh>
          <mesh position={[0, 0.098, 0]}>
            <boxGeometry args={[0.055, 0.045, 0.055]} />
            <meshStandardMaterial color="#262626" metalness={0.45} roughness={0.4} />
          </mesh>
          <mesh ref={butterflyRef} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.076, 0.076, 0.008, 20]} />
            <meshStandardMaterial
              color={STUDIO_PBR.warmBrass.color}
              metalness={STUDIO_PBR.warmBrass.metalness}
              roughness={STUDIO_PBR.warmBrass.roughness}
            />
          </mesh>
        </group>

        <group name="FuelSystem">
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
    </group>
  );
}
