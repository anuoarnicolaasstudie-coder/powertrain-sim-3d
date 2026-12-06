import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { computePowertrainStep } from './physics/solver';
import { BUILT_IN_PRESETS, loadCustomPresets, saveCustomPresets } from './presets';
import { PowertrainCanvas } from './scene/PowertrainCanvas';
import { useCustomAssets } from './scene/assets/useCustomAssets';
import { ControlPanel } from './components/ControlPanel';
import { MathBreakdownPanel } from './components/MathBreakdownPanel';
import { PerformanceChart } from './components/PerformanceChart';
import { PresetsPanel } from './components/PresetsPanel';
import { TelemetryHeader } from './components/TelemetryHeader';
import type { PowertrainMode, SimInputs, SimState, VehiclePreset } from './types/powertrain';

type HudTab = 'controls' | 'math' | 'charts' | 'presets';

const INITIAL_INPUTS: SimInputs = {
  throttle: 0.35,
  gearIndex: 0,
  roadGradeRad: 0,
};

export default function App() {
  const [customPresets, setCustomPresets] = useState<VehiclePreset[]>(() => loadCustomPresets());
  const allPresets = useMemo(
    () => [...BUILT_IN_PRESETS, ...customPresets],
    [customPresets],
  );

  const [activePresetId, setActivePresetId] = useState<string>(BUILT_IN_PRESETS[0].id);
  const activePreset = useMemo(
    () => allPresets.find((p) => p.id === activePresetId) ?? BUILT_IN_PRESETS[0],
    [allPresets, activePresetId],
  );

  const [inputs, setInputs] = useState<SimInputs>(INITIAL_INPUTS);
  const [paused, setPaused] = useState(false);
  const [timeScale, setTimeScale] = useState(1);
  const [cutaway, setCutaway] = useState(true);
  const [exploded, setExploded] = useState(false);
  const [activeTab, setActiveTab] = useState<HudTab>('controls');
  const {
    customAssets,
    assetReports,
    loadAssetFile,
    updateAssetTransform,
    resetAssetSlot,
    reportAsset,
  } = useCustomAssets();

  const tabScrollRef = useRef<HTMLDivElement>(null);
  const speedRef = useRef(0);
  const initialState = computePowertrainStep(activePreset, inputs, 0, 0, 0);
  const simStateRef = useRef<SimState>(initialState);
  const [hudState, setHudState] = useState<SimState>(initialState);

  const presetRef = useRef(activePreset);
  const inputsRef = useRef(inputs);
  const pausedRef = useRef(paused);
  const timeScaleRef = useRef(timeScale);

  presetRef.current = activePreset;
  inputsRef.current = inputs;
  pausedRef.current = paused;
  timeScaleRef.current = timeScale;

  useEffect(() => {
    tabScrollRef.current?.scrollTo({ top: 0 });
  }, [activeTab]);

  useEffect(() => {
    const next = computePowertrainStep(
      activePreset,
      inputs,
      speedRef.current,
      0,
      simStateRef.current.accelerationMs2,
    );
    simStateRef.current = next;
    setHudState(next);
  }, [activePreset, inputs]);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastHudSync = 0;

    const tick = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const clampedDt = Math.min(Math.max(rawDt, 0), 0.05);
      const effectiveDt = pausedRef.current ? 0 : clampedDt * timeScaleRef.current;

      const nextState = computePowertrainStep(
        presetRef.current,
        inputsRef.current,
        speedRef.current,
        effectiveDt,
        simStateRef.current.accelerationMs2,
      );
      speedRef.current = nextState.speedMs;
      simStateRef.current = nextState;

      if (now - lastHudSync >= 50) {
        lastHudSync = now;
        setHudState(nextState);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const switchToPreset = useCallback((nextPreset: VehiclePreset) => {
    speedRef.current = 0;
    setActivePresetId(nextPreset.id);
    setInputs((prev) => ({
      ...prev,
      gearIndex: Math.min(prev.gearIndex, Math.max(0, nextPreset.gearRatios.length - 1)),
      overrides: undefined,
    }));
  }, []);

  const peakTorqueNm = useMemo(
    () => Math.max(...activePreset.torqueCurve.map((pt) => pt.torqueNm), 1),
    [activePreset],
  );

  return (
    <div className="flex h-screen flex-col bg-[#181818] text-white">
      <TelemetryHeader activePreset={activePreset} hudState={hudState} />

      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <section className="relative min-h-[320px] flex-1 lg:min-h-0">
          <PowertrainCanvas
            simStateRef={simStateRef}
            mode={activePreset.mode}
            peakTorqueNm={peakTorqueNm}
            gearRatio={hudState.gearRatio}
            throttle={inputs.throttle}
            timeScale={timeScale}
            paused={paused}
            cutaway={cutaway}
            exploded={exploded}
            customAssets={customAssets}
            onAssetReport={reportAsset}
            onToggleCutaway={() => setCutaway((c) => !c)}
            onToggleExploded={() => setExploded((e) => !e)}
          />
        </section>

        <aside className="flex min-h-0 w-full flex-col border-t border-[#303030] bg-[#181818] lg:w-[424px] lg:border-t-0 lg:border-l xl:w-[448px]">
          <nav className="grid grid-cols-4 border-b border-[#303030] bg-[#202020] text-[12px] font-semibold uppercase tracking-[0.65px]">
            {([
              ['controls', 'Controls'],
              ['math', 'Math'],
              ['charts', 'Charts'],
              ['presets', 'Presets'],
            ] as const).map(([tabId, label]) => (
              <button
                key={tabId}
                type="button"
                onClick={() => setActiveTab(tabId)}
                className={`border-b-2 py-3 transition ${
                  activeTab === tabId
                    ? 'border-[#da291c] bg-[#181818] text-white'
                    : 'border-transparent text-[#969696] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div ref={tabScrollRef} className="min-h-0 flex-1 overflow-y-auto p-4">
            {activeTab === 'controls' && (
              <ControlPanel
                presets={allPresets}
                activePreset={activePreset}
                inputs={inputs}
                paused={paused}
                timeScale={timeScale}
                onSelectPreset={(id) => {
                  const found = allPresets.find((p) => p.id === id);
                  if (found) switchToPreset(found);
                }}
                onQuickModeSwitch={(mode: PowertrainMode) => {
                  if (activePreset.mode === mode) return;
                  const match = allPresets.find((p) => p.mode === mode);
                  if (match) switchToPreset(match);
                }}
                onChangeInputs={setInputs}
                onTogglePaused={() => setPaused((p) => !p)}
                onResetSpeed={() => {
                  speedRef.current = 0;
                  const next = computePowertrainStep(activePreset, inputs, 0, 0, 0);
                  simStateRef.current = next;
                  setHudState(next);
                }}
                onChangeTimeScale={setTimeScale}
              />
            )}
            {activeTab === 'math' && (
              <MathBreakdownPanel preset={activePreset} inputs={inputs} simState={hudState} />
            )}
            {activeTab === 'charts' && (
              <PerformanceChart preset={activePreset} inputs={inputs} simState={hudState} />
            )}
            {activeTab === 'presets' && (
              <PresetsPanel
                activePreset={activePreset}
                customPresets={customPresets}
                overrides={inputs.overrides}
                customAssets={customAssets}
                assetReports={assetReports}
                onImportPreset={(imported) => {
                  const updated = [...customPresets.filter((p) => p.id !== imported.id), imported];
                  setCustomPresets(updated);
                  saveCustomPresets(updated);
                  switchToPreset(imported);
                }}
                onDeleteCustomPreset={(id) => {
                  const updated = customPresets.filter((p) => p.id !== id);
                  setCustomPresets(updated);
                  saveCustomPresets(updated);
                  if (activePresetId === id) switchToPreset(BUILT_IN_PRESETS[0]);
                }}
                onLoadAssetFile={loadAssetFile}
                onUpdateAssetTransform={updateAssetTransform}
                onResetAssetSlot={resetAssetSlot}
              />
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
