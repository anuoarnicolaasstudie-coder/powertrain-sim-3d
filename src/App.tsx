import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BUILT_IN_PRESETS, loadCustomPresets, saveCustomPresets } from './presets';
import { PowertrainCanvas } from './scene/PowertrainCanvas';
import { useCustomAssets } from './scene/assets/useCustomAssets';
import { usePowertrainSim } from './hooks/usePowertrainSim';
import { ControlPanel } from './components/ControlPanel';
import { MathBreakdownPanel } from './components/MathBreakdownPanel';
import { PerformanceChart } from './components/PerformanceChart';
import { PresetsPanel } from './components/PresetsPanel';
import { TelemetryHeader } from './components/TelemetryHeader';
import type { PowertrainMode, SimInputs, VehiclePreset } from './types/powertrain';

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
  const [dynoPullActive, setDynoPullActive] = useState(false);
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
  const { simStateRef, hudState, hudThermal, resetForPreset, resetSpeed, resetThermal } =
    usePowertrainSim(activePreset, inputs, paused, timeScale, dynoPullActive, setInputs);

  useEffect(() => {
    tabScrollRef.current?.scrollTo({ top: 0 });
  }, [activeTab]);

  const switchToPreset = useCallback(
    (nextPreset: VehiclePreset) => {
      const nextInputs: SimInputs = {
        ...inputs,
        gearIndex: Math.min(inputs.gearIndex, Math.max(0, nextPreset.gearRatios.length - 1)),
        overrides: undefined,
      };
      setDynoPullActive(false);
      setActivePresetId(nextPreset.id);
      setInputs(nextInputs);
      resetForPreset(nextPreset, nextInputs);
    },
    [inputs, resetForPreset],
  );

  const handleManualInputsChange = useCallback(
    (next: SimInputs) => {
      if (dynoPullActive && (next.throttle !== inputs.throttle || next.gearIndex !== inputs.gearIndex)) {
        setDynoPullActive(false);
      }
      setInputs(next);
    },
    [dynoPullActive, inputs.throttle, inputs.gearIndex],
  );

  const handleToggleDynoPull = useCallback(() => {
    if (dynoPullActive) {
      setDynoPullActive(false);
      return;
    }
    const startInputs: SimInputs = {
      ...inputs,
      gearIndex: 0,
      throttle: 0.05,
    };
    setPaused(false);
    setInputs(startInputs);
    resetSpeed(startInputs);
    setDynoPullActive(true);
  }, [dynoPullActive, inputs, resetSpeed]);

  const handleResetSpeed = useCallback(() => {
    setDynoPullActive(false);
    resetSpeed();
  }, [resetSpeed]);

  const peakTorqueNm = useMemo(
    () => Math.max(...activePreset.torqueCurve.map((pt) => pt.torqueNm), 1),
    [activePreset],
  );

  return (
    <div className="flex h-screen flex-col bg-[#181818] text-white">
      <TelemetryHeader activePreset={activePreset} hudState={hudState} thermalState={hudThermal} />

      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <section className="relative min-h-[320px] flex-1 lg:min-h-0">
          <PowertrainCanvas
            simStateRef={simStateRef}
            mode={activePreset.mode}
            peakTorqueNm={peakTorqueNm}
            gearRatio={hudState.gearRatio}
            throttle={inputs.throttle}
            coreTempC={hudThermal.coreTempC}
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

        <aside className="flex min-h-0 min-w-0 w-full shrink-0 flex-col overflow-hidden border-t border-[#303030] bg-[#181818] lg:w-[424px] lg:border-t-0 lg:border-l xl:w-[448px]">
          <nav className="grid select-none grid-cols-4 border-b border-[#303030] bg-[#202020] text-[12px] font-semibold uppercase tracking-[0.65px]">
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

          <div ref={tabScrollRef} className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-4">
            {activeTab === 'controls' && (
              <ControlPanel
                presets={allPresets}
                activePreset={activePreset}
                inputs={inputs}
                paused={paused}
                timeScale={timeScale}
                dynoPullActive={dynoPullActive}
                onSelectPreset={(id) => {
                  const found = allPresets.find((p) => p.id === id);
                  if (found) switchToPreset(found);
                }}
                onQuickModeSwitch={(mode: PowertrainMode) => {
                  if (activePreset.mode === mode) return;
                  const match = allPresets.find((p) => p.mode === mode);
                  if (match) switchToPreset(match);
                }}
                onChangeInputs={handleManualInputsChange}
                onTogglePaused={() => setPaused((p) => !p)}
                onResetSpeed={handleResetSpeed}
                onResetThermal={resetThermal}
                onToggleDynoPull={handleToggleDynoPull}
                onChangeTimeScale={setTimeScale}
              />
            )}
            {activeTab === 'math' && (
              <MathBreakdownPanel
                preset={activePreset}
                inputs={inputs}
                simState={hudState}
                thermalState={hudThermal}
              />
            )}
            {activeTab === 'charts' && (
              <PerformanceChart
                preset={activePreset}
                inputs={inputs}
                simState={hudState}
                thermalState={hudThermal}
              />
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
