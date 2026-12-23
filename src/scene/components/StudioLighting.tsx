import { ContactShadows, Environment, Grid, Lightformer } from '@react-three/drei';

export function StudioLighting() {
  return (
    <>
      <fog attach="fog" args={['#181818', 15, 34]} />

      {/* Offline procedural studio cyclorama softboxes (zero remote CDN fetches) */}
      <Environment resolution={256}>
        {/* Primary overhead diffused studio softbox */}
        <Lightformer
          form="rect"
          intensity={3.1}
          color="#f8fafc"
          position={[0, 7.2, 0.8]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[16, 4.8, 1]}
        />
        {/* Crisp razor strip for mirror-turned cam lobes, billet spokes & carbon weave */}
        <Lightformer
          form="rect"
          intensity={4.2}
          color="#ffffff"
          position={[0.5, 5.4, -3.6]}
          rotation={[Math.PI / 3, 0, 0]}
          scale={[14, 0.9, 1]}
        />
        {/* Warm key strip for copper hairpins, titanium headers & brass synchros */}
        <Lightformer
          form="rect"
          intensity={2.8}
          color="#fff1df"
          position={[6.5, 3.6, 5.2]}
          rotation={[0, -Math.PI / 4, 0]}
          scale={[8.2, 3.4, 1]}
        />
        {/* High-contrast cool cyclorama rim strip for cast Al & dark silicon-steel */}
        <Lightformer
          form="rect"
          intensity={2.45}
          color="#cbd5e1"
          position={[-6.5, 3.3, -5.2]}
          rotation={[0, (3 * Math.PI) / 4, 0]}
          scale={[9.5, 3.0, 1]}
        />
        {/* Rear edge kicker strip for exhaust / turbo / chassis silhouette */}
        <Lightformer
          form="rect"
          intensity={2.1}
          color="#e2e8f0"
          position={[-2.5, 2.2, -6.8]}
          rotation={[0, 0, 0]}
          scale={[10, 1.4, 1]}
        />
        {/* Front editorial fill strip */}
        <Lightformer
          form="rect"
          intensity={1.35}
          color="#e5e7eb"
          position={[0, 1.5, 7.2]}
          rotation={[0, Math.PI, 0]}
          scale={[11.5, 2.4, 1]}
        />
        {/* Subtle Rosso-warm studio floor bounce */}
        <Lightformer
          form="rect"
          intensity={0.65}
          color="#3a2828"
          position={[0, -4, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[16, 16, 1]}
        />
      </Environment>

      <ambientLight intensity={0.38} />
      <directionalLight
        position={[6, 9, 6]}
        intensity={2.05}
        color="#ffffff"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.012}
        shadow-camera-left={-4.6}
        shadow-camera-right={4.6}
        shadow-camera-top={3.4}
        shadow-camera-bottom={-3.4}
        shadow-camera-near={4}
        shadow-camera-far={20}
      />
      <directionalLight position={[-6.5, 4.6, -5.5]} intensity={1.05} color="#93c5fd" />
      <directionalLight position={[1.5, 2.4, -7.2]} intensity={0.65} color="#fde68a" />

      <ContactShadows
        position={[0, 0.002, 0]}
        opacity={0.58}
        scale={17}
        blur={2.2}
        far={3.8}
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
