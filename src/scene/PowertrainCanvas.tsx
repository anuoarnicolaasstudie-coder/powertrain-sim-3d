import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import type { PowertrainMode, SimState } from '../types/powertrain';
import type { CustomAssetEntry, HybridModelValidation, ModelSlotId } from './assets/modelRegistry';
import { StudioLighting } from './components/StudioLighting';
import { AmbientOcclusion } from './components/AmbientOcclusion';
import { HybridIceEngine } from './components/HybridIceEngine';
import { HybridEvMotor } from './components/HybridEvMotor';
import { DrivelineMesh } from './components/DrivelineMesh';
import { HybridChassisRig } from './components/HybridChassisRig';
import { CanvasHudControls, type ChassisViewMode } from './components/CanvasHudControls';
import { CameraRig } from './components/CameraRig';
import type { CameraView } from './camera/cameraPresets';
import { InspectorSceneGroup } from './inspector/InspectorSceneGroup';
import { PartInspectorOverlay } from './inspector/PartInspectorOverlay';
import { buildPartInspectionInfo } from './inspector/partCatalog';

interface PowertrainCanvasProps {
  simStateRef: React.MutableRefObject<SimState>;
  mode: PowertrainMode;
  peakTorqueNm: number;
  gearRatio: number;
  throttle: number;
  brakePedal?: number;
  timeScale: number;
  paused: boolean;
  cutaway: boolean;
  exploded: boolean;
  coreTempC?: number;
  discTempC?: number;
  boostMaxPa?: number;
  chassisMode?: ChassisViewMode;
  onChangeChassisMode?: (mode: ChassisViewMode) => void;
  selectedPart?: string | null;
  onSelectPart?: (part: string | null) => void;
  customAssets?: Partial<Record<ModelSlotId, CustomAssetEntry>>;
  onAssetReport?: (slot: ModelSlotId, report: HybridModelValidation | null) => void;
  onToggleCutaway: () => void;
  onToggleExploded: () => void;
}

export function PowertrainCanvas({
  simStateRef,
  mode,
  peakTorqueNm,
  gearRatio,
  throttle,
  brakePedal = 0,
  timeScale,
  paused,
  cutaway,
  exploded,
  coreTempC,
  discTempC,
  boostMaxPa = 0,
  chassisMode: controlledChassisMode,
  onChangeChassisMode,
  selectedPart: controlledPart,
  onSelectPart,
  customAssets,
  onAssetReport,
  onToggleCutaway,
  onToggleExploded,
}: PowertrainCanvasProps) {
  const wheelAngleRef = useRef(0);
  const [view, setView] = useState<CameraView>({ id: 'iso' });
  const [internalChassisMode, setInternalChassisMode] = useState<ChassisViewMode>('off');
  const [hoveredPart, setHoveredPart] = useState<string | null>(null);
  const [internalSelected, setInternalSelected] = useState<string | null>(null);
  const [, setTelemetryTick] = useState(0);

  const chassisMode = controlledChassisMode ?? internalChassisMode;
  const setChassisMode = (next: ChassisViewMode) => {
    if (controlledChassisMode === undefined) setInternalChassisMode(next);
    onChangeChassisMode?.(next);
  };
  const hasTurbo = mode === 'ICE' && (boostMaxPa > 0 || simStateRef.current.turbo.enabled);
  const effectiveBrakePedal = brakePedal || simStateRef.current.brakes.brakePedal;
  const effectiveDiscTempC = discTempC ?? simStateRef.current.brakes.discTempC;

  const selectedPart = controlledPart !== undefined ? controlledPart : internalSelected;
  const setSelectedPart = (next: string | null) => {
    if (controlledPart === undefined) setInternalSelected(next);
    onSelectPart?.(next);
  };

  const inspectedPart = selectedPart ?? hoveredPart;

  useEffect(() => {
    setHoveredPart(null);
    setInternalSelected(null);
    onSelectPart?.(null);
    if (view.id === 'turbo' && !hasTurbo) setView({ id: 'iso' });
  }, [mode, hasTurbo]);

  useEffect(() => {
    if (!inspectedPart) return;
    const id = window.setInterval(() => setTelemetryTick((t) => (t + 1) % 10000), 120);
    return () => window.clearInterval(id);
  }, [inspectedPart]);

  const s = simStateRef.current;
  const estTempC =
    coreTempC ??
    (mode === 'ICE'
      ? 92 + (Math.abs(s.enginePowerW) / 220000) * 165
      : 48 + (Math.abs(s.enginePowerW) / 220000) * 42);

  const inspectorInfo = useMemo(
    () => (inspectedPart ? buildPartInspectionInfo(inspectedPart, s, mode, estTempC, gearRatio) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [inspectedPart, mode, estTempC, gearRatio, s.engineRpm, s.engineTorqueNm, s.gearIndex, s.speedMs, effectiveBrakePedal, effectiveDiscTempC],
  );

  const engineTargetX = exploded ? 2.24 : 1.75;
  const handleFreeCamera = () => setView((v) => (v.id === null ? v : { id: null }));

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#181818]">
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.15 }}
        camera={{ position: [5.5, 3.2, 5.9], fov: 40, near: 0.03, far: 60 }}
        onPointerMissed={(e) => e.type === 'click' && setSelectedPart(null)}
      >
        {/* No scene background: the #181818 page shows through, untouched by tone mapping */}
        <StudioLighting />
        <AmbientOcclusion />

        <InspectorSceneGroup
          selectedPart={selectedPart}
          hoveredPart={hoveredPart}
          onHoverPart={setHoveredPart}
          onSelectPart={setSelectedPart}
        >
          {mode === 'ICE' ? (
            <HybridIceEngine
              simStateRef={simStateRef}
              timeScale={timeScale}
              paused={paused}
              cutaway={cutaway}
              exploded={exploded}
              hasTurbo={hasTurbo}
              targetX={engineTargetX}
              throttle={throttle}
              coreTempC={coreTempC}
              peakTorqueNm={peakTorqueNm}
              asset={customAssets?.ice}
              onReport={onAssetReport}
            />
          ) : (
            <HybridEvMotor
              simStateRef={simStateRef}
              timeScale={timeScale}
              paused={paused}
              cutaway={cutaway}
              exploded={exploded}
              targetX={engineTargetX}
              peakTorqueNm={peakTorqueNm}
              asset={customAssets?.ev}
              onReport={onAssetReport}
            />
          )}

          <DrivelineMesh
            simStateRef={simStateRef}
            wheelAngleRef={wheelAngleRef}
            mode={mode}
            timeScale={timeScale}
            paused={paused}
            cutaway={cutaway}
            exploded={exploded}
            gearRatio={gearRatio}
            discTempC={discTempC}
            gearboxAsset={customAssets?.gearbox}
            wheelAsset={customAssets?.wheel}
            onAssetReport={onAssetReport}
          />

          <HybridChassisRig
            simStateRef={simStateRef}
            wheelAngleRef={wheelAngleRef}
            mode={mode}
            chassisMode={chassisMode}
            exploded={exploded}
            coreTempC={estTempC}
            discTempC={discTempC}
            asset={customAssets?.chassis}
            onReport={onAssetReport}
          />
        </InspectorSceneGroup>

        <CameraRig view={view} exploded={exploded} mode={mode} onFree={handleFreeCamera} />
      </Canvas>

      <CanvasHudControls
        mode={mode}
        hasTurbo={hasTurbo}
        activeCam={view.id}
        cutaway={cutaway}
        exploded={exploded}
        chassisMode={chassisMode}
        onSelectCamera={(id) => setView({ id })}
        onToggleCutaway={onToggleCutaway}
        onToggleExploded={onToggleExploded}
        onChangeChassisMode={setChassisMode}
      />

      <PartInspectorOverlay
        info={inspectorInfo}
        pinned={Boolean(selectedPart)}
        onClear={() => setSelectedPart(null)}
      />
    </div>
  );
}
