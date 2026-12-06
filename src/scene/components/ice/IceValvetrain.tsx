import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimState } from '../../../types/powertrain';
import {
  createCamLobeGeometry,
  createHelicalSpringGeometry,
  createValveGeometry,
} from '../../geometry/engineParts';

interface IceValvetrainProps {
  crankPhaseRef: React.MutableRefObject<number>;
  simStateRef: React.MutableRefObject<SimState>;
  cylinderX: readonly number[];
  firingOffsets: readonly number[];
}

const CAM_Y = 0.88;
const CAM_Z = 0.13;
const VALVE_TILT = 0.34; // ~19.5 deg pent-roof angle
const MAX_LIFT = 0.04;
const VALVE_X_PAIR = [-0.046, 0.046];
const TOWER_X = [-0.6, -0.3, 0, 0.3, 0.6];

export function IceValvetrain({
  crankPhaseRef,
  simStateRef,
  cylinderX,
  firingOffsets,
}: IceValvetrainProps) {
  const inCamRef = useRef<THREE.Group>(null);
  const exCamRef = useRef<THREE.Group>(null);
  const inValveRefs = useRef<(THREE.Mesh | null)[]>([]);
  const exValveRefs = useRef<(THREE.Mesh | null)[]>([]);
  const inSpringRefs = useRef<(THREE.Mesh | null)[]>([]);
  const exSpringRefs = useRef<(THREE.Mesh | null)[]>([]);
  const sparkMatRefs = useRef<(THREE.MeshStandardMaterial | null)[]>([]);

  const geos = useMemo(
    () => ({
      camLobe: createCamLobeGeometry(0.032, 0.032),
      valve: createValveGeometry(0.185, 0.031),
      spring: createHelicalSpringGeometry(0.022, 0.125, 5, 0.0042),
    }),
    [],
  );

  useEffect(() => () => { geos.camLobe.dispose(); geos.valve.dispose(); geos.spring.dispose(); }, [geos]);

  useFrame(() => {
    const theta = crankPhaseRef.current;
    const camTheta = theta * 0.5;
    const cycle720 = theta % (Math.PI * 4);
    const firingActive = simStateRef.current.engineTorqueNm > 5;

    if (inCamRef.current) inCamRef.current.rotation.x = camTheta;
    if (exCamRef.current) exCamRef.current.rotation.x = camTheta;

    for (let c = 0; c < 4; c += 1) {
      // Relative 720-deg cycle: Power [0..PI], Exhaust [PI..2PI], Intake [2PI..3PI], Comp [3PI..4PI]
      const sinceFire = (cycle720 - firingOffsets[c] + Math.PI * 4) % (Math.PI * 4);

      const exLiftNorm =
        sinceFire >= Math.PI && sinceFire <= Math.PI * 2
          ? Math.sin(sinceFire - Math.PI)
          : 0;
      const inLiftNorm =
        sinceFire >= Math.PI * 2 && sinceFire <= Math.PI * 3
          ? Math.sin(sinceFire - Math.PI * 2)
          : 0;

      for (let v = 0; v < 2; v += 1) {
        const idx = c * 2 + v;
        const iv = inValveRefs.current[idx];
        if (iv) iv.position.y = -inLiftNorm * MAX_LIFT;
        const ispr = inSpringRefs.current[idx];
        if (ispr) ispr.scale.y = 1 - inLiftNorm * 0.34;

        const ev = exValveRefs.current[idx];
        if (ev) ev.position.y = -exLiftNorm * MAX_LIFT;
        const espr = exSpringRefs.current[idx];
        if (espr) espr.scale.y = 1 - exLiftNorm * 0.34;
      }

      // Bright electric spark arc right at firing TDC (sinceFire in [0, 0.28])
      const sparkMat = sparkMatRefs.current[c];
      if (sparkMat) {
        const spark = firingActive && sinceFire < 0.28 ? Math.sin((sinceFire / 0.28) * Math.PI) : 0;
        sparkMat.opacity = spark;
        sparkMat.emissiveIntensity = spark * 6;
      }
    }
  });

  return (
    <group name="DOHC_Valvetrain">
      {/* 5 Machined Cam Bearing Bridge Towers */}
      {TOWER_X.map((tx, idx) => (
        <mesh key={`tower-${idx}`} position={[tx, 0.85, 0]}>
          <boxGeometry args={[0.042, 0.085, 0.36]} />
          <meshStandardMaterial color="#8b95a5" metalness={0.82} roughness={0.28} />
        </mesh>
      ))}

      {/* Intake Camshaft (+Z) & 8 Phased Cam Lobes */}
      <group ref={inCamRef} name="IntakeCamshaft" position={[0, CAM_Y, CAM_Z]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.022, 0.022, 1.44, 16]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.18} />
        </mesh>
        {cylinderX.map((cx, cIdx) => {
          // Intake peak at sinceFire = 2.5*PI => cam angle = (firingOffset + 2.5*PI)/2
          const lobePhase = -(firingOffsets[cIdx] + Math.PI * 2.5) * 0.5;
          return VALVE_X_PAIR.map((vx, vIdx) => (
            <mesh
              key={`inlobe-${cIdx}-${vIdx}`}
              geometry={geos.camLobe}
              position={[cx + vx, 0, 0]}
              rotation={[lobePhase + VALVE_TILT, Math.PI / 2, 0]}
              castShadow
            >
              <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.16} />
            </mesh>
          ));
        })}
      </group>

      {/* Exhaust Camshaft (-Z) & 8 Phased Cam Lobes */}
      <group ref={exCamRef} name="ExhaustCamshaft" position={[0, CAM_Y, -CAM_Z]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.022, 0.022, 1.44, 16]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.18} />
        </mesh>
        {cylinderX.map((cx, cIdx) => {
          // Exhaust peak at sinceFire = 1.5*PI => cam angle = (firingOffset + 1.5*PI)/2
          const lobePhase = -(firingOffsets[cIdx] + Math.PI * 1.5) * 0.5;
          return VALVE_X_PAIR.map((vx, vIdx) => (
            <mesh
              key={`exlobe-${cIdx}-${vIdx}`}
              geometry={geos.camLobe}
              position={[cx + vx, 0, 0]}
              rotation={[lobePhase - VALVE_TILT, Math.PI / 2, 0]}
              castShadow
            >
              <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.16} />
            </mesh>
          ));
        })}
      </group>

      {/* 16 Angled Poppet Valves, Compressing Helical Springs & 4 Center Spark Plugs */}
      {cylinderX.map((cx, cIdx) => (
        <group key={`head-cyl-${cIdx}`}>
          {VALVE_X_PAIR.map((vx, vIdx) => {
            const idx = cIdx * 2 + vIdx;
            return (
              <group key={`vpair-${idx}`}>
                {/* Intake Valve (+Z, +VALVE_TILT) with bucket tappet & retainer */}
                <group position={[cx + vx, 0.64, 0.044]} rotation={[VALVE_TILT, 0, 0]}>
                  <group
                    ref={(el) => {
                      inValveRefs.current[idx] = el as unknown as THREE.Mesh;
                    }}
                  >
                    <mesh geometry={geos.valve}>
                      <meshStandardMaterial color="#d4d8e0" metalness={0.92} roughness={0.18} />
                    </mesh>
                    {/* Machined steel bucket tappet & spring retainer seating beneath cam lobe */}
                    <mesh position={[0, 0.172, 0]}>
                      <cylinderGeometry args={[0.024, 0.024, 0.022, 16]} />
                      <meshStandardMaterial color="#94a3b8" metalness={0.92} roughness={0.18} />
                    </mesh>
                  </group>
                  <mesh
                    ref={(el) => {
                      inSpringRefs.current[idx] = el;
                    }}
                    geometry={geos.spring}
                    position={[0, 0.045, 0]}
                  >
                    <meshStandardMaterial color="#4c98b9" metalness={0.85} roughness={0.25} />
                  </mesh>
                </group>

                {/* Exhaust Valve (-Z, -VALVE_TILT) with bucket tappet & retainer */}
                <group position={[cx + vx, 0.64, -0.044]} rotation={[-VALVE_TILT, 0, 0]}>
                  <group
                    ref={(el) => {
                      exValveRefs.current[idx] = el as unknown as THREE.Mesh;
                    }}
                  >
                    <mesh geometry={geos.valve}>
                      <meshStandardMaterial color="#c9a581" metalness={0.9} roughness={0.22} />
                    </mesh>
                    <mesh position={[0, 0.172, 0]}>
                      <cylinderGeometry args={[0.024, 0.024, 0.022, 16]} />
                      <meshStandardMaterial color="#94a3b8" metalness={0.92} roughness={0.18} />
                    </mesh>
                  </group>
                  <mesh
                    ref={(el) => {
                      exSpringRefs.current[idx] = el;
                    }}
                    geometry={geos.spring}
                    position={[0, 0.045, 0]}
                  >
                    <meshStandardMaterial color="#da291c" metalness={0.78} roughness={0.28} />
                  </mesh>
                </group>
              </group>
            );
          })}

          {/* Center-Mounted Spark Plug & Ignition Arc */}
          <group position={[cx, 0.72, 0]}>
            <mesh position={[0, 0.11, 0]}>
              <cylinderGeometry args={[0.014, 0.016, 0.14, 12]} />
              <meshStandardMaterial color="#f5f5f5" roughness={0.25} metalness={0.1} />
            </mesh>
            <mesh position={[0, 0.015, 0]}>
              <cylinderGeometry args={[0.019, 0.019, 0.055, 6]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.22} />
            </mesh>
            <mesh position={[0, -0.045, 0]}>
              <sphereGeometry args={[0.022, 12, 12]} />
              <meshStandardMaterial
                ref={(el) => {
                  sparkMatRefs.current[cIdx] = el;
                }}
                color="#e0f2fe"
                emissive="#38bdf8"
                emissiveIntensity={0}
                transparent
                opacity={0}
                depthWrite={false}
              />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}
