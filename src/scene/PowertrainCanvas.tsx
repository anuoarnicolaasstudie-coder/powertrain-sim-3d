import { useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { Grid, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { PowertrainMode, SimState } from '../types/powertrain';
import { IceEngineMesh } from './components/IceEngineMesh';
import { EvMotorMesh } from './components/EvMotorMesh';
import { DrivelineMesh } from './components/DrivelineMesh';

interface PowertrainCanvasProps {
  simStateRef: React.MutableRefObject<SimState>;
  mode: PowertrainMode;
  peakTorqueNm: number;
  gearRatio: number;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  exploded: boolean;
  onToggleCutaway: () => void;
  onToggleExploded: () => void;
}

const DEFAULT_CAMERA_POS: [number, number, number] = [4.8, 2.8, 5.4];

export function PowertrainCanvas({
  simStateRef,
  mode,
  peakTorqueNm,
  gearRatio,
  timeScale,
  paused,
  cutaway,
  exploded,
  onToggleCutaway,
  onToggleExploded,
}: PowertrainCanvasProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const engineX = exploded ? 2.5 : 1.75;

  const handleResetCamera = () => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    ctrl.object.position.set(...DEFAULT_CAMERA_POS);
    ctrl.target.set(0, 0.4, 0);
    ctrl.update();
  };

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: DEFAULT_CAMERA_POS, fov: 42, near: 0.1, far: 100 }}
      >
        <color attach="background" args={['#020617']} />
        <ambientLight intensity={0.55} />
        <directionalLight position={[6, 8, 6]} intensity={1.35} castShadow />
        <directionalLight position={[-5, 4, -5]} intensity={0.45} color="#38bdf8" />

        <Grid
          position={[0, 0, 0]}
          args={[16, 16]}
          cellSize={0.5}
          cellThickness={0.5}
          cellColor="#1e293b"
          sectionSize={2}
          sectionThickness={1}
          sectionColor="#334155"
          fadeDistance={18}
        />

        {mode === 'ICE' ? (
          <IceEngineMesh
            simStateRef={simStateRef}
            timeScale={timeScale}
            paused={paused}
            cutaway={cutaway}
            positionX={engineX}
          />
        ) : (
          <EvMotorMesh
            simStateRef={simStateRef}
            timeScale={timeScale}
            paused={paused}
            cutaway={cutaway}
            positionX={engineX}
            peakTorqueNm={peakTorqueNm}
          />
        )}

        <DrivelineMesh
          simStateRef={simStateRef}
          timeScale={timeScale}
          paused={paused}
          cutaway={cutaway}
          exploded={exploded}
          gearRatio={gearRatio}
        />

        <OrbitControls
          ref={controlsRef}
          makeDefault
          target={[0, 0.4, 0]}
          minDistance={2.4}
          maxDistance={14}
        />
      </Canvas>

      {/* Top-left view toggles */}
      <div className="pointer-events-auto absolute top-3 left-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleResetCamera}
          className="rounded-lg border border-slate-700 bg-slate-900/85 px-2.5 py-1.5 text-xs font-medium text-slate-200 backdrop-blur hover:border-sky-500 hover:text-white"
        >
          Reset Camera
        </button>
        <button
          type="button"
          onClick={onToggleCutaway}
          aria-pressed={cutaway}
          className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium backdrop-blur transition ${
            cutaway
              ? 'border-sky-500 bg-sky-500/20 text-sky-300'
              : 'border-slate-700 bg-slate-900/85 text-slate-300 hover:border-slate-500'
          }`}
        >
          Cutaway {cutaway ? 'On' : 'Off'}
        </button>
        <button
          type="button"
          onClick={onToggleExploded}
          aria-pressed={exploded}
          className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium backdrop-blur transition ${
            exploded
              ? 'border-amber-500 bg-amber-500/20 text-amber-300'
              : 'border-slate-700 bg-slate-900/85 text-slate-300 hover:border-slate-500'
          }`}
        >
          Exploded {exploded ? 'On' : 'Off'}
        </button>
      </div>

      {/* Bottom-left legend */}
      <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-3 rounded-lg border border-slate-800 bg-slate-900/85 px-3 py-1.5 text-xs text-slate-300 backdrop-blur">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-green-400" />
          <span>Tractive Force (Fₜ → +X)</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
          <span>Resistance (Fᵣₑₛ → −X)</span>
        </span>
      </div>
    </div>
  );
}
