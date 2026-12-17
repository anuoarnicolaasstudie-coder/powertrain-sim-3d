import type { PerformanceBenchmarks } from '../hooks/useBenchmarks';
import type { PowertrainMode, SimInputs, VehiclePreset } from '../types/powertrain';
import { DynoToolbarCard } from './DynoToolbarCard';
import { ParameterOverrides } from './ParameterOverrides';
import { PrecisionSlider } from './PrecisionSlider';

interface ControlPanelProps {
  presets: VehiclePreset[];
  activePreset: VehiclePreset;
  inputs: SimInputs;
  paused: boolean;
  timeScale: number;
  dynoPullActive: boolean;
  hardBrakeActive: boolean;
  benchmarks: PerformanceBenchmarks;
  onSelectPreset: (presetId: string) => void;
  onQuickModeSwitch: (mode: PowertrainMode) => void;
  onChangeInputs: (next: SimInputs) => void;
  onTogglePaused: () => void;
  onResetSpeed: () => void;
  onResetThermal: () => void;
  onToggleDynoPull: () => void;
  onToggleHardBrake: () => void;
  onChangeTimeScale: (scale: number) => void;
}

export function ControlPanel({
  presets, activePreset, inputs, paused, timeScale, dynoPullActive, hardBrakeActive, benchmarks,
  onSelectPreset, onQuickModeSwitch, onChangeInputs,
  onTogglePaused, onResetSpeed, onResetThermal, onToggleDynoPull, onToggleHardBrake, onChangeTimeScale,
}: ControlPanelProps) {
  const isIce = activePreset.mode === 'ICE';
  const modeAccentHex = isIce ? '#da291c' : '#4c98b9';
  const gradeDeg = (inputs.roadGradeRad * 180) / Math.PI;
  const throttlePct = Math.round(inputs.throttle * 100);
  const brakePct = Math.round((inputs.brakePedal ?? 0) * 100);
  const turboEnabled = isIce && (activePreset.iceGeometry?.boostMaxPa ?? 0) > 0;

  return (
    <div className="space-y-4 text-sm">
      {/* Powertrain & Preset */}
      <div className="space-y-3 border border-[#303030] bg-[#262626] p-4">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="preset-select" className="text-[11px] font-semibold uppercase tracking-[1.1px] text-[#969696]">
            Vehicle Preset
          </label>
          <div role="group" aria-label="Powertrain mode" className="inline-flex border border-[#303030] bg-[#181818] text-[11px]">
            {(['ICE', 'EV'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={activePreset.mode === m}
                onClick={() => onQuickModeSwitch(m)}
                className={`border-r border-[#303030] px-3 py-1 font-mono font-semibold uppercase tracking-[1.1px] transition last:border-r-0 ${
                  activePreset.mode === m
                    ? m === 'ICE'
                      ? 'bg-[#da291c] text-white'
                      : 'bg-[#4c98b9] text-white'
                    : 'text-[#969696] hover:text-white'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
        <select
          id="preset-select"
          value={activePreset.id}
          onChange={(e) => onSelectPreset(e.target.value)}
          className="w-full border border-[#303030] bg-[#181818] px-3 py-2 text-xs font-medium text-white focus:border-white"
        >
          {presets.map((p) => (
            <option key={p.id} value={p.id}>
              [{p.mode}] {p.name}
            </option>
          ))}
        </select>
      </div>

      <DynoToolbarCard
        isIce={isIce}
        turboEnabled={turboEnabled}
        paused={paused}
        timeScale={timeScale}
        dynoPullActive={dynoPullActive}
        hardBrakeActive={hardBrakeActive}
        benchmarks={benchmarks}
        onTogglePaused={onTogglePaused}
        onResetSpeed={onResetSpeed}
        onResetThermal={onResetThermal}
        onToggleDynoPull={onToggleDynoPull}
        onToggleHardBrake={onToggleHardBrake}
        onChangeTimeScale={onChangeTimeScale}
      />

      {/* Primary Driver Inputs */}
      <div className="space-y-3.5 border border-[#303030] bg-[#262626] p-4">
        <PrecisionSlider
          label="Throttle Position"
          displayValue={`${throttlePct}%`}
          valueText={`${throttlePct} percent throttle`}
          min={0}
          max={100}
          step={1}
          value={throttlePct}
          accentHex={modeAccentHex}
          onChange={(val) => onChangeInputs({ ...inputs, throttle: val / 100 })}
        />

        <PrecisionSlider
          label="Brake Pedal"
          displayValue={`${brakePct}%`}
          valueText={`${brakePct} percent braking`}
          min={0}
          max={100}
          step={1}
          value={brakePct}
          accentHex="#f13a2c"
          onChange={(val) => onChangeInputs({ ...inputs, brakePedal: val / 100 })}
        />

        <div>
          <div className="mb-2 flex justify-between text-xs">
            <span className="text-[11px] font-semibold uppercase tracking-[1.1px] text-[#969696]">
              Transmission Gate
            </span>
            <span className="font-mono tabular-nums text-white">
              i<sub>g</sub> = {(activePreset.gearRatios[inputs.gearIndex] ?? 1).toFixed(2)}
            </span>
          </div>
          <div
            role="group"
            aria-label="Transmission gear selection"
            className={`grid gap-1.5 ${
              activePreset.gearRatios.length === 1 ? 'grid-cols-1' : 'grid-cols-3 sm:grid-cols-6 lg:grid-cols-3'
            }`}
          >
            {activePreset.gearRatios.map((ratio, idx) => {
              const active = inputs.gearIndex === idx;
              return (
                <button
                  key={`gear-${idx}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeInputs({ ...inputs, gearIndex: idx })}
                  className={`flex items-center justify-between border px-2.5 py-2 font-mono text-xs font-semibold transition ${
                    active
                      ? isIce
                        ? 'border-[#da291c] bg-[#da291c] text-white'
                        : 'border-[#4c98b9] bg-[#4c98b9] text-white'
                      : 'border-[#303030] bg-[#202020] text-[#969696] hover:border-[#3d3d3d] hover:text-white'
                  }`}
                >
                  <span>{activePreset.gearRatios.length === 1 ? '1-Speed' : `G${idx + 1}`}</span>
                  <span className="text-[10px] opacity-80">{ratio.toFixed(2)}</span>
                </button>
              );
            })}
          </div>
        </div>

        <PrecisionSlider
          label={<>Road Grade (<span className="normal-case">α</span>)</>}
          displayValue={`${gradeDeg.toFixed(1)}°`}
          valueText={`${gradeDeg.toFixed(1)} degrees road grade`}
          min={-15}
          max={20}
          step={0.5}
          value={Number(gradeDeg.toFixed(1))}
          accentHex="#03904a"
          onChange={(val) => onChangeInputs({ ...inputs, roadGradeRad: (val * Math.PI) / 180 })}
        />
      </div>

      <ParameterOverrides
        activePreset={activePreset}
        inputs={inputs}
        modeAccentHex={modeAccentHex}
        onChangeInputs={onChangeInputs}
      />
    </div>
  );
}
