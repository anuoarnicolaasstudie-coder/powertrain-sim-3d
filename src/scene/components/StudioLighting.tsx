import { ContactShadows, Environment, Grid, Lightformer } from '@react-three/drei';

export function StudioLighting() {
  return (
    <>
      <fog attach="fog" args={['#090a0c', 12, 26]} />

      {/* Offline procedural IBL softboxes (no external HDRI network fetch) */}
      <Environment resolution={256}>
        <Lightformer
          form="rect"
          intensity={2.4}
          color="#e2e8f0"
          position={[0, 7, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[12, 4, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.8}
          color="#fff7ed"
          position={[6, 3.5, 5]}
          rotation={[0, -Math.PI / 4, 0]}
          scale={[6, 3, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.5}
          color="#38bdf8"
          position={[-6, 3, -5]}
          rotation={[0, (3 * Math.PI) / 4, 0]}
          scale={[7, 2.5, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.45}
          color="#334155"
          position={[0, -4, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[14, 14, 1]}
        />
      </Environment>

      <ambientLight intensity={0.25} />
      <directionalLight
        position={[6, 9, 6]}
        intensity={1.6}
        color="#f8fafc"
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <directionalLight position={[-6, 4, -5]} intensity={0.65} color="#38bdf8" />

      <ContactShadows
        position={[0, 0.002, 0]}
        opacity={0.55}
        scale={14}
        blur={2.2}
        far={3}
        color="#000000"
      />

      <Grid
        position={[0, 0, 0]}
        args={[18, 18]}
        cellSize={0.5}
        cellThickness={0.5}
        cellColor="#181b21"
        sectionSize={2}
        sectionThickness={0.9}
        sectionColor="#272c36"
        fadeDistance={16}
      />
    </>
  );
}
