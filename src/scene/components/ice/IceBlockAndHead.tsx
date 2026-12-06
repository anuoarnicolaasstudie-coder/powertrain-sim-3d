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
      {/* Sculpted Cast-Aluminum Cylinder Block Deck & Crankcase Skirt */}
      <mesh position={[0, 0.36, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.34, 0.54, 0.48]} />
        <meshStandardMaterial
          color="#828b99"
          metalness={0.74}
          roughness={0.34}
          transparent={cutaway}
          opacity={cutaway ? 0.16 : 0.94}
          depthWrite={!cutaway}
        />
      </mesh>
      {/* Flared Lower Crankcase Skirt */}
      <mesh position={[0, 0.01, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.32, 0.24, 0.58]} />
        <meshStandardMaterial
          color="#6e7785"
          metalness={0.74}
          roughness={0.36}
          transparent={cutaway}
          opacity={cutaway ? 0.18 : 0.94}
          depthWrite={!cutaway}
        />
      </mesh>

      {/* External Cast Structural Ribs & 4 Brass Core/Freeze Plugs per Flank */}
      {[-1, 1].map((side) => (
        <group key={`flank-${side}`}>
          {cylinderX.map((cx, idx) => (
            <group key={`plug-${side}-${idx}`}>
              <mesh position={[cx, 0.38, side * 0.244]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.044, 0.044, 0.012, 16]} />
                <meshStandardMaterial color="#d4a048" metalness={0.86} roughness={0.26} />
              </mesh>
              <mesh position={[cx + 0.15, 0.24, side * 0.26]}>
                <boxGeometry args={[0.022, 0.32, 0.03]} />
                <meshStandardMaterial
                  color="#949eab"
                  metalness={0.76}
                  roughness={0.34}
                  transparent={cutaway}
                  opacity={cutaway ? 0.35 : 0.95}
                />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* 5 Bolted Main Bearing Caps along Crankshaft */}
      {MAIN_CAP_X.map((mx, idx) => (
        <mesh key={`cap-${idx}`} position={[mx, -0.05, 0]}>
          <boxGeometry args={[0.046, 0.14, 0.26]} />
          <meshStandardMaterial color="#525a66" metalness={0.82} roughness={0.3} />
        </mesh>
      ))}

      {/* Side-Mounted Spin-On Oil Filter & Finned Oil Cooler (-Z lower flank) */}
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

      {/* Finned Cast-Aluminum Baffled Oil Pan / Sump */}
      <group position={[0, -0.19, 0]}>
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
        {/* Brass oil drain plug */}
        <mesh position={[-0.59, -0.11, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.018, 0.018, 0.025, 6]} />
          <meshStandardMaterial color="#d4a048" metalness={0.88} roughness={0.22} />
        </mesh>
      </group>

      {/* Sculpted DOHC Cylinder Head Casting */}
      <mesh position={[0, 0.77, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.34, 0.28, 0.52]} />
        <meshStandardMaterial
          color="#9aa3b0"
          metalness={0.78}
          roughness={0.3}
          transparent={cutaway}
          opacity={cutaway ? 0.14 : 0.94}
          depthWrite={!cutaway}
        />
      </mesh>

      {/* Twin-Hump Wrinkle-Red Ferrari Valve Cover + Recessed Spark Valley + 4 Coil Packs */}
      <group position={[0, 0.96, 0]}>
        {[-0.145, 0.145].map((hz, idx) => (
          <group key={`cam-hump-${idx}`} position={[0, 0, hz]}>
            <mesh castShadow>
              <boxGeometry args={[1.3, 0.11, 0.19]} />
              <meshStandardMaterial
                color="#b91c1c"
                metalness={0.38}
                roughness={0.55}
                transparent={cutaway}
                opacity={cutaway ? 0.34 : 0.98}
                depthWrite={!cutaway}
              />
            </mesh>
            <mesh position={[0, 0.06, 0]}>
              <boxGeometry args={[1.22, 0.014, 0.024]} />
              <meshStandardMaterial color="#e5e7eb" metalness={0.92} roughness={0.18} />
            </mesh>
          </group>
        ))}
        {/* Recessed Central Spark Plug Valley & 4 Red-Top Coil-On-Plug Packs */}
        <mesh position={[0, -0.025, 0]}>
          <boxGeometry args={[1.28, 0.04, 0.14]} />
          <meshStandardMaterial color="#262626" metalness={0.55} roughness={0.42} />
        </mesh>
        {cylinderX.map((cx, idx) => (
          <mesh key={`coil-${idx}`} position={[cx, 0.025, 0]} castShadow>
            <boxGeometry args={[0.075, 0.06, 0.075]} />
            <meshStandardMaterial color="#da291c" metalness={0.42} roughness={0.35} />
          </mesh>
        ))}
        {/* Knurled Billet Oil Filler Cap */}
        <mesh position={[0.5, 0.075, 0.145]}>
          <cylinderGeometry args={[0.044, 0.044, 0.04, 18]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.18} />
        </mesh>
      </group>

      {/* Grounded Dyno Engine Test-Stand Cradle Flush on y = 0 */}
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
