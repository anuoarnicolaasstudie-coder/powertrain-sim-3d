import { STUDIO_PBR } from '../../materials/pbrPalette';
import { POWERTRAIN_Y } from '../../visualSpeed';

interface IceBlockAndHeadProps {
  cutaway: boolean;
  cylinderX: readonly number[];
}

const STAND_BASE_Y = -POWERTRAIN_Y + 0.015;
const STAND_LEG_H = POWERTRAIN_Y - 0.34;
const MAIN_CAP_X = [-0.6, -0.3, 0, 0.3, 0.6];

export function IceBlockAndHead({ cutaway, cylinderX }: IceBlockAndHeadProps) {
  return (
    <group name="EngineBlockAndHead">
      <group name="Block">
        {cutaway && (
          <>
            <pointLight position={[0, 0.06, 0]} color="#f59e0b" intensity={0.85} distance={1.15} decay={2} />
            <pointLight position={[0, 0.36, 0]} color="#dc2626" intensity={0.65} distance={1.1} decay={2} />
          </>
        )}
        <mesh position={[0, 0.36, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.34, 0.54, 0.48]} />
          <meshStandardMaterial
            color={STUDIO_PBR.castAluminum.color}
            metalness={STUDIO_PBR.castAluminum.metalness}
            roughness={STUDIO_PBR.castAluminum.roughness}
            transparent={cutaway}
            opacity={cutaway ? 0.16 : 0.94}
            depthWrite={!cutaway}
          />
        </mesh>
        <mesh position={[0, 0.01, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.32, 0.24, 0.58]} />
          <meshStandardMaterial
            color="#757e8a"
            metalness={STUDIO_PBR.castAluminum.metalness}
            roughness={STUDIO_PBR.castAluminum.roughness}
            transparent={cutaway}
            opacity={cutaway ? 0.18 : 0.94}
            depthWrite={!cutaway}
          />
        </mesh>
        {[-1, 1].map((side) => (
          <group key={`flank-${side}`}>
            {cylinderX.map((cx, idx) => (
              <group key={`plug-${side}-${idx}`}>
                <mesh position={[cx, 0.38, side * 0.244]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.044, 0.044, 0.012, 16]} />
                  <meshStandardMaterial
                    color={STUDIO_PBR.warmBrass.color}
                    metalness={STUDIO_PBR.warmBrass.metalness}
                    roughness={STUDIO_PBR.warmBrass.roughness}
                  />
                </mesh>
                <mesh position={[cx + 0.15, 0.24, side * 0.26]}>
                  <boxGeometry args={[0.022, 0.32, 0.03]} />
                  <meshStandardMaterial
                    color={STUDIO_PBR.castAluminum.color}
                    metalness={STUDIO_PBR.castAluminum.metalness}
                    roughness={STUDIO_PBR.castAluminum.roughness}
                    transparent={cutaway}
                    opacity={cutaway ? 0.35 : 0.95}
                  />
                </mesh>
              </group>
            ))}
          </group>
        ))}
        {MAIN_CAP_X.map((mx, idx) => (
          <mesh key={`cap-${idx}`} position={[mx, -0.05, 0]}>
            <boxGeometry args={[0.046, 0.14, 0.26]} />
            <meshStandardMaterial
              color={STUDIO_PBR.forgedSteel.color}
              metalness={STUDIO_PBR.forgedSteel.metalness}
              roughness={STUDIO_PBR.forgedSteel.roughness}
            />
          </mesh>
        ))}
        <group position={[0.28, 0.06, -0.36]} rotation={[0.45, 0, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.068, 0.068, 0.16, 18]} />
            <meshStandardMaterial color="#202020" metalness={0.45} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.09, 0]}>
            <cylinderGeometry args={[0.078, 0.078, 0.04, 18]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.82} roughness={0.28} />
          </mesh>
        </group>
      </group>

      <group name="OilPan" position={[0, -0.19, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1.28, 0.14, 0.56]} />
          <meshStandardMaterial color="#343a44" metalness={0.68} roughness={0.38} />
        </mesh>
        <mesh position={[-0.22, -0.09, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.72, 0.11, 0.48]} />
          <meshStandardMaterial color="#2a2f38" metalness={0.68} roughness={0.4} />
        </mesh>
        {[-0.16, -0.08, 0, 0.08, 0.16].map((fz, idx) => (
          <mesh key={`sump-fin-${idx}`} position={[-0.22, -0.152, fz]}>
            <boxGeometry args={[0.66, 0.016, 0.014]} />
            <meshStandardMaterial color="#64748b" metalness={0.8} roughness={0.3} />
          </mesh>
        ))}
        <mesh position={[-0.59, -0.11, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.018, 0.018, 0.025, 6]} />
          <meshStandardMaterial
            color={STUDIO_PBR.warmBrass.color}
            metalness={STUDIO_PBR.warmBrass.metalness}
            roughness={STUDIO_PBR.warmBrass.roughness}
          />
        </mesh>
      </group>

      <mesh name="CylinderHead" position={[0, 0.77, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.34, 0.28, 0.52]} />
        <meshStandardMaterial
          color={STUDIO_PBR.castAluminum.color}
          metalness={STUDIO_PBR.castAluminum.metalness}
          roughness={STUDIO_PBR.castAluminum.roughness}
          transparent={cutaway}
          opacity={cutaway ? 0.14 : 0.94}
          depthWrite={!cutaway}
        />
      </mesh>

      <group name="ValveCover" position={[0, 0.96, 0]}>
        {[-0.145, 0.145].map((hz, idx) => (
          <group key={`cam-hump-${idx}`} position={[0, 0, hz]}>
            <mesh castShadow>
              <boxGeometry args={[1.3, 0.11, 0.19]} />
              <meshStandardMaterial
                color={STUDIO_PBR.rossoCrinkle.color}
                metalness={STUDIO_PBR.rossoCrinkle.metalness}
                roughness={STUDIO_PBR.rossoCrinkle.roughness}
                transparent={cutaway}
                opacity={cutaway ? 0.32 : 0.98}
                depthWrite={!cutaway}
              />
            </mesh>
            <mesh position={[0, 0.06, 0]}>
              <boxGeometry args={[1.22, 0.014, 0.024]} />
              <meshStandardMaterial
                color={STUDIO_PBR.cncBillet.color}
                metalness={STUDIO_PBR.cncBillet.metalness}
                roughness={STUDIO_PBR.cncBillet.roughness}
              />
            </mesh>
          </group>
        ))}
        <mesh position={[0, -0.025, 0]}>
          <boxGeometry args={[1.28, 0.04, 0.14]} />
          <meshStandardMaterial color="#262626" metalness={0.55} roughness={0.42} />
        </mesh>
        <group name="IgnitionCoils">
          {cylinderX.map((cx, idx) => (
            <mesh key={`coil-${idx}`} position={[cx, 0.025, 0]} castShadow>
              <boxGeometry args={[0.075, 0.06, 0.075]} />
              <meshStandardMaterial color="#da291c" metalness={0.42} roughness={0.35} />
            </mesh>
          ))}
        </group>
        <mesh position={[0.5, 0.075, 0.145]}>
          <cylinderGeometry args={[0.044, 0.044, 0.04, 18]} />
          <meshStandardMaterial
            color={STUDIO_PBR.cncBillet.color}
            metalness={STUDIO_PBR.cncBillet.metalness}
            roughness={STUDIO_PBR.cncBillet.roughness}
          />
        </mesh>
      </group>

      <group>
        <mesh position={[0, STAND_BASE_Y, 0]} receiveShadow>
          <boxGeometry args={[1.22, 0.03, 0.74]} />
          <meshStandardMaterial color="#202020" metalness={0.68} roughness={0.44} />
        </mesh>
        {[-0.46, 0.46].map((lx) =>
          [-0.28, 0.28].map((lz) => (
            <mesh
              key={`leg-${lx}-${lz}`}
              position={[lx, STAND_BASE_Y + 0.015 + STAND_LEG_H * 0.5, lz]}
              castShadow
            >
              <boxGeometry args={[0.075, STAND_LEG_H, 0.075]} />
              <meshStandardMaterial color="#363c48" metalness={0.75} roughness={0.38} />
            </mesh>
          )),
        )}
      </group>
    </group>
  );
}
