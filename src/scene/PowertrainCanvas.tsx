import { useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { PowertrainMode, SimState } from '../types/powertrain';
import { StudioLighting } from './components/StudioLighting';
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

type CameraPresetId = 'iso' | 'engine' | 'gearbox' | 'axle';

interface CameraGoal {
  pos: THREE.Vector3;
  target: THREE.Vector3;
}

const PRESET_LABELS: Array<[CameraPresetId, string]> = [
  ['iso', 'Iso'],
  ['engine', 'Engine'],
  ['gearbox', 'Gearbox'],
  ['axle', 'Axle'],
];

function getPresetGoal(id: CameraPresetId, exploded: boolean): CameraGoal {
  const dx = exploded ? 0.75 : 0;
  switch (id) {
    case 'engine':
      return {
        pos: new THREE.Vector3(3.25 + dx, 1.5, 2.05),
        target: new THREE.Vector3(1.75 + dx, 0.65, 0),
      };
    case 'gearbox':
      return {
        pos: new THREE.Vector3(1.35 + dx * 0.35, 1.15, 2.05),
        target: new THREE.Vector3(0.55 + dx * 0.35, 0.32, 0),
      };
    case 'axle':
      return {
        pos: new THREE.Vector3(-2.75 - dx, 1.25, 2.55),
        target: new THREE.Vector3(-1.75 - dx, 0.42, 0),
      };
    case 'iso':
    default:
      return {
        pos: new THREE.Vector3(4.8, 2.7, 5.2),
        target: new THREE.Vector3(0, 0.45, 0),
      };
  }
}

function CameraRig({
  goalRef,
  controlsRef,
}: {
  goalRef: React.MutableRefObject<CameraGoal | null>;
  controlsRef: React.MutableRefObject<OrbitControlsImpl | null>;
}) {
  const { camera } = useThree();

  useFrame((_, rawDelta) => {
    const goal = goalRef.current;
    const ctrl = controlsRef.current;
    if (!goal || !ctrl) return;

    const alpha = 1 - Math.exp(-Math.min(rawDelta, 0.05) * 8);
    camera.position.lerp(goal.pos, alpha);
    ctrl.target.lerp(goal.target, alpha);
    ctrl.update();

    if (
      camera.position.distanceTo(goal.pos) < 0.02 &&
      ctrl.target.distanceTo(goal.target) < 0.02
    ) {
      camera.position.copy(goal.pos);
      ctrl.target.copy(goal.target);
      ctrl.update();
      goalRef.current = null;
    }
  });

  return null;
}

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
  const cameraGoalRef = useRef<CameraGoal | null>(null);
  const [activeCam, setActiveCam] = useState<CameraPresetId>('iso');

  const engineX = exploded ? 2.5 : 1.75;

  const handleSelectCamera = (id: CameraPresetId) => {
    setActiveCam(id);
    cameraGoalRef.current = getPresetGoal(id, exploded);
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#090a0c]">
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.15,
        }}
        camera={{ position: [4.8, 2.7, 5.2], fov: 40, near: 0.1, far: 100 }}
      >
        <color attach="background" args={['#090a0c']} />
        <StudioLighting />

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

        <CameraRig goalRef={cameraGoalRef} controlsRef={controlsRef} />
        <OrbitControls
          ref={controlsRef}
          makeDefault
          target={[0, 0.45, 0]}
          minDistance={1.8}
          maxDistance={14}
          maxPolarAngle={Math.PI / 2 - 0.04}
          onStart={() => {
            cameraGoalRef.current = null;
          }}
        />
      </Canvas>

      {/* Top-left floating glassmorphic camera & view controls */}
      <div className="pointer-events-auto absolute top-3 left-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center rounded-lg border border-white/10 bg-[#111317]/85 p-0.5 backdrop-blur-md">
          {PRESET_LABELS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => handleSelectCamera(id)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold tracking-wide transition ${
                activeCam === id
                  ? 'bg-white/15 text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onToggleCutaway}
          aria-pressed={cutaway}
          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold backdrop-blur-md transition ${
            cutaway
              ? 'border-sky-400/50 bg-sky-500/20 text-sky-300'
              : 'border-white/10 bg-[#111317]/85 text-zinc-400 hover:text-zinc-100'
          }`}
        >
          Cutaway {cutaway ? 'On' : 'Off'}
        </button>

        <button
          type="button"
          onClick={onToggleExploded}
          aria-pressed={exploded}
          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold backdrop-blur-md transition ${
            exploded
              ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
              : 'border-white/10 bg-[#111317]/85 text-zinc-400 hover:text-zinc-100'
          }`}
        >
          Exploded {exploded ? 'On' : 'Off'}
        </button>
      </div>

      {/* Bottom-left force vector legend */}
      <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-3 rounded-lg border border-white/10 bg-[#111317]/80 px-3 py-1.5 text-[11px] text-zinc-300 backdrop-blur-md">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
          <span className="font-mono">Fₜ (+X)</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-red-400 shadow-[0_0_8px_#f87171]" />
          <span className="font-mono">Fᵣₑₛ (−X)</span>
        </span>
      </div>
    </div>
  );
}
