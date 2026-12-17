import { ContactShadows, Environment, Grid, Lightformer } from '@react-three/drei';

export function StudioLighting() {
  return (
    <>
      <fog attach="fog" args={['#181818', 15, 34]} />

      {/* Offline procedural studio IBL softboxes (zero remote CDN fetches) */}
      <Environment resolution={256}>
        {/* Overhead showroom diffused softbox */}
        <Lightformer
          form="rect"
          intensity={3.2}
          color="#f8fafc"
          position={[0, 7, 1]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[15, 5.5, 1]}
        />
        {/* Warm key strip for copper hairpins, titanium headers & brass synchros */}
        <Lightformer
          form="rect"
          intensity={2.6}
          color="#fff4e6"
          position={[6, 3.8, 5]}
          rotation={[0, -Math.PI / 4, 0]}
          scale={[7.5, 3.6, 1]}
        />
        {/* Cool studio rim strip for CNC billet & dark silicon-steel edge separation */}
        <Lightformer
          form="rect"
          intensity={2.0}
          color="#cbd5e1"
          position={[-6, 3.4, -5]}
          rotation={[0, (3 * Math.PI) / 4, 0]}
          scale={[8.5, 3.2, 1]}
        />
        {/* Front fill strip */}
        <Lightformer
          form="rect"
          intensity={1.35}
          color="#e5e7eb"
          position={[0, 1.5, 7]}
          rotation={[0, Math.PI, 0]}
          scale={[11, 2.5, 1]}
        />
        {/* Subtle low specular bounce */}
        <Lightformer
          form="rect"
          intensity={0.7}
          color="#404040"
          position={[0, -4, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[16, 16, 1]}
        />
      </Environment>

      <ambientLight intensity={0.42} />
      <directionalLight
        position={[6, 9, 6]}
        intensity={1.9}
        color="#ffffff"
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <directionalLight position={[-6, 4.5, -5]} intensity={0.85} color="#93c5fd" />

      <ContactShadows
        position={[0, 0.002, 0]}
        opacity={0.54}
        scale={16}
        blur={2.3}
        far={3.5}
        color="#000000"
      />

      <Grid
        position={[0, 0, 0]}
        args={[22, 22]}
        cellSize={0.5}
        cellThickness={0.5}
        cellColor="#262626"
        sectionSize={2}
        sectionThickness={0.9}
        sectionColor="#363636"
        fadeDistance={19}
      />
    </>
  );
}
