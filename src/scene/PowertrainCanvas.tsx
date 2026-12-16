import { useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { PowertrainMode, SimState } from '../types/powertrain';
import type {
  CustomAssetEntry,
  HybridModelValidation,
  ModelSlotId,
} from './assets/modelRegistry';
import { StudioLighting } from './components/StudioLighting';
import { HybridIceEngine } from './components/HybridIceEngine';
import { HybridEvMotor } from './components/HybridEvMotor';
import { DrivelineMesh } from './components/DrivelineMesh';

interface PowertrainCanvasProps {
  simStateRef: React.MutableRefObject<SimState>;
  mode: PowertrainMode;
  peakTorqueNm: number;
  gearRatio: number;
  throttle: number;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  exploded: boolean;
  customAssets?: Partial<Record<ModelSlotId, CustomAssetEntry>>;
  onAssetReport?: (slot: ModelSlotId, report: HybridModelValidation | null) => void;
  onToggleCutaway: () => void;
  onToggleExploded: () => void;
}

type CameraPresetId = 'iso' | 'engine' | 'valvetrain' | 'gearbox' | 'axle';

interface CameraGoal {
  pos: THREE.Vector3;
  target: THREE.Vector3;
}

const PRESET_LABELS: Array<[CameraPresetId, string]> = [
  ['iso', 'Iso'],
  ['engine', 'Engine'],
  ['valvetrain', 'Head'],
  ['gearbox', 'Gearbox'],
  ['axle', 'Axle'],
];

function getPresetGoal(id: CameraPresetId, exploded: boolean, mode: PowertrainMode): CameraGoal {
  const dx = exploded ? 0.45 : 0;
  if (id === 'valvetrain') {
    return mode === 'EV'
      ? { pos: new THREE.Vector3(2.85 + dx, 1.92, 1.75), target: new THREE.Vector3(1.75 + dx, 0.96, 0) }
      : { pos: new THREE.Vector3(2.55 + dx, 1.82, 1.15), target: new THREE.Vector3(1.75 + dx, 1.38, 0) };
  }
  if (id === 'engine') return { pos: new THREE.Vector3(3.35 + dx, 1.85, 2.25), target: new THREE.Vector3(1.75 + dx, 0.96, 0) };
  if (id === 'gearbox') return { pos: new THREE.Vector3(1.45 + dx * 0.35, 1.4, 2.25), target: new THREE.Vector3(0.55 + dx * 0.35, 0.58, 0) };
  if (id === 'axle') return { pos: new THREE.Vector3(-3.75 - dx, 2.05, 2.95), target: new THREE.Vector3(-1.75 - dx, 0.48, 0) };
  return { pos: new THREE.Vector3(5.5, 3.2, 5.9), target: new THREE.Vector3(0, 0.62, 0) };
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
  simStateRef, mode, peakTorqueNm, gearRatio, throttle, timeScale, paused,
  cutaway, exploded, customAssets, onAssetReport, onToggleCutaway, onToggleExploded,
}: PowertrainCanvasProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const cameraGoalRef = useRef<CameraGoal | null>(null);
  const [activeCam, setActiveCam] = useState<CameraPresetId>('iso');

  const engineX = exploded ? 2.2 : 1.75;

  const handleSelectCamera = (id: CameraPresetId) => {
    setActiveCam(id);
    cameraGoalRef.current = getPresetGoal(id, exploded, mode);
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#181818]">
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.15,
        }}
        camera={{ position: [5.5, 3.2, 5.9], fov: 40, near: 0.1, far: 100 }}
      >
        <color attach="background" args={['#181818']} />
        <StudioLighting />

        {mode === 'ICE' ? (
          <HybridIceEngine
            simStateRef={simStateRef}
            timeScale={timeScale}
            paused={paused}
            cutaway={cutaway}
            positionX={engineX}
            throttle={throttle}
            asset={customAssets?.ice}
            onReport={onAssetReport}
          />
        ) : (
          <HybridEvMotor
            simStateRef={simStateRef}
            timeScale={timeScale}
            paused={paused}
            cutaway={cutaway}
            positionX={engineX}
            peakTorqueNm={peakTorqueNm}
            asset={customAssets?.ev}
            onReport={onAssetReport}
          />
        )}

        <DrivelineMesh
          simStateRef={simStateRef}
          mode={mode}
          timeScale={timeScale}
          paused={paused}
          cutaway={cutaway}
          exploded={exploded}
          gearRatio={gearRatio}
          wheelAsset={customAssets?.wheel}
          onAssetReport={onAssetReport}
        />

        <CameraRig goalRef={cameraGoalRef} controlsRef={controlsRef} />
        <OrbitControls
          ref={controlsRef}
          makeDefault
          target={[0, 0.62, 0]}
          minDistance={0.65}
          maxDistance={14}
          maxPolarAngle={Math.PI / 2 - 0.04}
          onStart={() => {
            cameraGoalRef.current = null;
          }}
        />
      </Canvas>

      {/* Top-left Ferrari outlined ghost camera & view controls (0px corners, single-row on 390px) */}
      <div className="pointer-events-auto absolute top-2.5 left-2.5 right-2.5 flex flex-wrap items-center gap-1.5 sm:top-4 sm:left-4 sm:gap-2">
        <div className="inline-flex items-center border border-[#303030] bg-[#181818]/90 backdrop-blur-sm">
          {PRESET_LABELS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => handleSelectCamera(id)}
              className={`border-r border-[#303030] px-2 py-1 text-[10px] font-semibold uppercase tracking-[1px] transition last:border-r-0 sm:px-3 sm:py-1.5 sm:text-[11px] sm:tracking-[1.1px] ${
                activeCam === id
                  ? 'bg-[#da291c] text-white'
                  : 'text-[#969696] hover:bg-[#262626] hover:text-white'
              }`}
            >
              {id === 'valvetrain' && mode === 'EV' ? 'Inverter' : label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onToggleCutaway}
          aria-pressed={cutaway}
          className={`border px-2 py-1 text-[10px] font-semibold uppercase tracking-[1px] backdrop-blur-sm transition sm:px-3 sm:py-1.5 sm:text-[11px] sm:tracking-[1.1px] ${
            cutaway
              ? 'border-white bg-[#262626]/95 text-white'
              : 'border-[#303030] bg-[#181818]/90 text-[#969696] hover:border-[#3d3d3d] hover:text-white'
          }`}
        >
          Cutaway
        </button>

        <button
          type="button"
          onClick={onToggleExploded}
          aria-pressed={exploded}
          className={`border px-2 py-1 text-[10px] font-semibold uppercase tracking-[1px] backdrop-blur-sm transition sm:px-3 sm:py-1.5 sm:text-[11px] sm:tracking-[1.1px] ${
            exploded
              ? 'border-[#f6e500] bg-[#262626]/95 text-[#f6e500]'
              : 'border-[#303030] bg-[#181818]/90 text-[#969696] hover:border-[#3d3d3d] hover:text-white'
          }`}
        >
          Exploded
        </button>
      </div>

      {/* Bottom-left editorial force vector legend + B-Rep CAD badge */}
      <div className="pointer-events-none absolute right-3 bottom-3 hidden border border-[#303030] bg-[#181818]/90 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[1px] text-[#03904a] sm:block sm:right-4 sm:bottom-4">
        B-REP CAD · STEP / GLB
      </div>
      <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-3.5 border border-[#303030] bg-[#181818]/90 px-3 py-2 text-[11px] leading-normal text-[#969696] backdrop-blur-sm sm:bottom-4 sm:left-4">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 bg-[#03904a]" />
          <span className="font-mono text-white">
            F<sub>t</sub> (+X)
          </span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 bg-[#4c98b9]" />
          <span className="font-mono text-white">
            F<sub>brake</sub> (−X)
          </span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 bg-[#f13a2c]" />
          <span className="font-mono text-white">
            F<sub>res</sub> (−X)
          </span>
        </span>
      </div>
    </div>
  );
}
