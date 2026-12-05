import { ContactShadows, Environment, Grid, Lightformer } from '@react-three/drei';

export function StudioLighting() {
  return (
    <>
      <fog attach="fog" args={['#181818', 15, 32]} />

      {/* Offline procedural studio IBL softboxes (zero external HDRI fetches) */}
      <Environment resolution={256}>
        <Lightformer
          form="rect"
          intensity={3.1}
          color="#f5f5f5"
          position={[0, 7, 1]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[14, 5, 1]}
        />
        <Lightformer
          form="rect"
          intensity={2.4}
          color="#fff7ed"
          position={[6, 3.8, 5]}
          rotation={[0, -Math.PI / 4, 0]}
          scale={[7, 3.5, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.8}
          color="#cbd5e1"
          position={[-6, 3.2, -5]}
          rotation={[0, (3 * Math.PI) / 4, 0]}
          scale={[8, 3, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.25}
          color="#e5e7eb"
          position={[0, 1.5, 7]}
          rotation={[0, Math.PI, 0]}
          scale={[10, 2.5, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.75}
          color="#525252"
          position={[0, -4, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[16, 16, 1]}
        />
      </Environment>

      <ambientLight intensity={0.44} />
      <directionalLight
        position={[6, 9, 6]}
        intensity={1.85}
        color="#ffffff"
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <directionalLight position={[-6, 4.5, -5]} intensity={0.8} color="#93c5fd" />

      <ContactShadows
        position={[0, 0.002, 0]}
        opacity={0.52}
        scale={16}
        blur={2.4}
        far={3.5}
        color="#000000"
      />

      <Grid
        position={[0, 0, 0]}
        args={[20, 20]}
        cellSize={0.5}
        cellThickness={0.5}
        cellColor="#262626"
        sectionSize={2}
        sectionThickness={0.9}
        sectionColor="#363636"
        fadeDistance={18}
      />
    </>
  );
}
