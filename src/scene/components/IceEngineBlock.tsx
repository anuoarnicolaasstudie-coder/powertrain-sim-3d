import { POWERTRAIN_Y } from '../visualSpeed';

interface IceEngineBlockProps {
  cutaway: boolean;
  cylinderX: readonly number[];
}

const STAND_BASE_Y = -POWERTRAIN_Y + 0.015;
const STAND_LEG_H = POWERTRAIN_Y - 0.31;

export function IceEngineBlock({ cutaway, cylinderX }: IceEngineBlockProps) {
  return (
    <>
      {/* Cast aluminum engine block */}
      <mesh position={[0, 0.27, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.34, 0.82, 0.6]} />
        <meshStandardMaterial
          color="#7c8594"
          metalness={0.72}
          roughness={0.34}
          transparent={cutaway}
          opacity={cutaway ? 0.22 : 0.94}
          depthWrite={!cutaway}
        />
      </mesh>

      {/* Lower dark oil pan */}
      <mesh position={[0, -0.22, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.26, 0.18, 0.54]} />
        <meshStandardMaterial color="#2a2f3a" metalness={0.62} roughness={0.42} />
      </mesh>

      {/* Grounded dyno test-stand cradle flush on y = 0 */}
      <group>
        <mesh position={[0, STAND_BASE_Y, 0]} receiveShadow>
          <boxGeometry args={[1.2, 0.03, 0.72]} />
          <meshStandardMaterial color="#1f242d" metalness={0.68} roughness={0.44} />
        </mesh>
        {[-0.44, 0.44].map((lx) =>
          [-0.26, 0.26].map((lz) => (
            <mesh
              key={`leg-${lx}-${lz}`}
              position={[lx, STAND_BASE_Y + 0.015 + STAND_LEG_H * 0.5, lz]}
              castShadow
            >
              <boxGeometry args={[0.08, STAND_LEG_H, 0.08]} />
              <meshStandardMaterial color="#363c48" metalness={0.75} roughness={0.38} />
            </mesh>
          )),
        )}
      </group>

      {/* Ribbed motorsport valve cover + oil filler cap */}
      <group position={[0, 0.74, 0]}>
        <mesh castShadow>
          <boxGeometry args={[1.28, 0.13, 0.48]} />
          <meshStandardMaterial color="#2c3038" metalness={0.55} roughness={0.35} />
        </mesh>
        {[-0.14, 0, 0.14].map((rz, idx) => (
          <mesh key={`rib-${idx}`} position={[0, 0.072, rz]}>
            <boxGeometry args={[1.2, 0.018, 0.03]} />
            <meshStandardMaterial color="#ef4444" metalness={0.5} roughness={0.3} />
          </mesh>
        ))}
        <mesh position={[0.46, 0.09, 0]}>
          <cylinderGeometry args={[0.05, 0.05, 0.04, 16]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.22} />
        </mesh>
      </group>

      {/* 4 Intake runners & plenum cleanly seated into +Z head face */}
      <mesh position={[0, 0.52, 0.44]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.072, 0.072, 1.12, 18]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.28} />
      </mesh>
      {cylinderX.map((cx, idx) => (
        <mesh key={`runner-${idx}`} position={[cx, 0.56, 0.34]} rotation={[1.15, 0, 0]}>
          <cylinderGeometry args={[0.038, 0.038, 0.22, 14]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.24} />
        </mesh>
      ))}

      {/* 4 Tubular exhaust header pipes & collector (-Z side) */}
      <mesh position={[0, 0.44, -0.46]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.06, 0.065, 1.14, 16]} />
        <meshStandardMaterial color="#b48a64" metalness={0.82} roughness={0.28} />
      </mesh>
      {cylinderX.map((cx, idx) => (
        <mesh key={`exhaust-${idx}`} position={[cx, 0.51, -0.35]} rotation={[-0.85, 0, 0]} castShadow>
          <cylinderGeometry args={[0.036, 0.036, 0.26, 12]} />
          <meshStandardMaterial color="#c49a74" metalness={0.84} roughness={0.26} />
        </mesh>
      ))}

      {/* Front timing pulleys & serpentine belt (+X nose) */}
      <group position={[0.71, 0, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.13, 0.13, 0.05, 22]} />
          <meshStandardMaterial color="#4b5563" metalness={0.8} roughness={0.28} />
        </mesh>
        {[-0.11, 0.11].map((cz, idx) => (
          <mesh key={`cam-${idx}`} position={[0, 0.66, cz]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.095, 0.095, 0.045, 20]} />
            <meshStandardMaterial color="#38bdf8" metalness={0.82} roughness={0.24} />
          </mesh>
        ))}
        {[-0.145, 0.145].map((bz, idx) => (
          <mesh
            key={`belt-${idx}`}
            position={[0, 0.33, bz * 0.92]}
            rotation={[idx === 0 ? -0.07 : 0.07, 0, 0]}
          >
            <boxGeometry args={[0.035, 0.68, 0.014]} />
            <meshStandardMaterial color="#333945" roughness={0.78} metalness={0.2} />
          </mesh>
        ))}
        <mesh position={[0, 0.755, 0]}>
          <boxGeometry args={[0.035, 0.014, 0.24]} />
          <meshStandardMaterial color="#333945" roughness={0.78} metalness={0.2} />
        </mesh>
      </group>
    </>
  );
}
