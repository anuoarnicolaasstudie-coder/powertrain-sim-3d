import { useState, type CSSProperties } from 'react';
import type { PowertrainMode, SimInputs, SimOverrides, VehiclePreset } from '../types/powertrain';

interface ControlPanelProps {
  presets: VehiclePreset[];
  activePreset: VehiclePreset;
  inputs: SimInputs;
  paused: boolean;
  timeScale: number;
  onSelectPreset: (presetId: string) => void;
  onQuickModeSwitch: (mode: PowertrainMode) => void;
  onChangeInputs: (next: SimInputs) => void;
  onTogglePaused: () => void;
  onResetSpeed: () => void;
  onChangeTimeScale: (scale: number) => void;
}

const TIME_SCALES = [0.1, 0.25, 1];

const OVERRIDE_FIELDS: Array<{
  key: keyof SimOverrides; label: string; unit: string; min: number; max: number; step: number; decimals: number; fallback: number;
}> = [
  { key: 'tireFrictionCoeff', label: 'Tire Grip μ', unit: '', min: 0.2, max: 1.2, step: 0.05, decimals: 2, fallback: 0.95 },
  { key: 'massKg', label: 'Mass m (kg)', unit: 'kg', min: 600, max: 3500, step: 25, decimals: 0, fallback: 1400 },
  { key: 'finalDriveRatio', label: 'Final Drive iᶠ', unit: '', min: 2.0, max: 12.0, step: 0.1, decimals: 2, fallback: 4.1 },
  { key: 'dragCoeff', label: 'Drag Coeff Cᵈ', unit: '', min: 0.15, max: 0.65, step: 0.01, decimals: 2, fallback: 0.3 },
  { key: 'frontalAreaM2', label: 'Frontal Area A', unit: 'm²', min: 1.4, max: 4.0, step: 0.05, decimals: 2, fallback: 2.25 },
];

export function ControlPanel({
  presets, activePreset, inputs, paused, timeScale,
  onSelectPreset, onQuickModeSwitch, onChangeInputs,
  onTogglePaused, onResetSpeed, onChangeTimeScale,
}: ControlPanelProps) {
  const [showOverrides, setShowOverrides] = useState(false);

  const isIce = activePreset.mode === 'ICE';
  const modeAccentHex = isIce ? '#da291c' : '#4c98b9';
  const gradeDeg = (inputs.roadGradeRad * 180) / Math.PI;
  const overrides = inputs.overrides ?? {};

  const updateOverride = (key: keyof SimOverrides, value: number | undefined) => {
    onChangeInputs({ ...inputs, overrides: { ...overrides, [key]: value } });
  };

  return (
    <div className="space-y-4 text-sm">
      {/* Powertrain & Preset */}
      <div className="space-y-3 border border-[#303030] bg-[#262626] p-4">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="preset-select" className="text-[11px] font-semibold uppercase tracking-[1.1px] text-[#969696]">
            Vehicle Preset
          </label>
          <div className="inline-flex border border-[#303030] bg-[#181818] text-[11px]">
            {(['ICE', 'EV'] as const).map((m) => (
              <button
                key={m}
                type="button"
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
          className="w-full border border-[#303030] bg-[#181818] px-3 py-2 text-xs font-medium text-white focus:border-white focus:outline-none"
        >
          {presets.map((p) => (
            <option key={p.id} value={p.id}>
              [{p.mode}] {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* Dyno Playback & Time Scale */}
      <div className="flex flex-wrap items-center justify-between gap-2 border border-[#303030] bg-[#262626] p-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePaused}
            className={`border px-3 py-1.5 text-[11px] font-bold uppercase tracking-[1.2px] transition ${
              paused
                ? 'border-[#03904a] bg-[#03904a] text-white hover:opacity-90'
                : 'border-[#da291c] bg-[#da291c] text-white hover:bg-[#b01e0a]'
            }`}
          >
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button
            type="button"
            onClick={onResetSpeed}
            className="border border-[#3d3d3d] bg-[#202020] px-2.5 py-1.5 font-mono text-[11px] font-medium text-white transition hover:border-white"
          >
            Zero Speed (v = 0)
          </button>
        </div>
        <div className="inline-flex border border-[#303030] bg-[#181818]">
          {TIME_SCALES.map((scale) => (
            <button
              key={scale}
              type="button"
              onClick={() => onChangeTimeScale(scale)}
              className={`border-r border-[#303030] px-2.5 py-1 font-mono text-[11px] font-semibold transition last:border-r-0 ${
                timeScale === scale ? 'bg-white text-[#181818]' : 'text-[#969696] hover:text-white'
              }`}
            >
              {scale}x
            </button>
          ))}
        </div>
      </div>

      {/* Primary Driver Inputs */}
      <div className="space-y-4 border border-[#303030] bg-[#262626] p-4">
        <div>
          <div className="mb-2 flex justify-between text-xs">
            <span className="text-[11px] font-semibold uppercase tracking-[1.1px] text-[#969696]">
              Throttle Position
            </span>
            <span className="font-mono font-semibold tabular-nums text-white">
              {Math.round(inputs.throttle * 100)}%
            </span>
          </div>
          <input
            aria-label="Throttle" type="range" min={0} max={100} step={1}
            value={Math.round(inputs.throttle * 100)}
            onChange={(e) => onChangeInputs({ ...inputs, throttle: Number(e.target.value) / 100 })}
            style={{ '--slider-accent': modeAccentHex } as CSSProperties}
            className="sim-slider"
          />
        </div>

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

        <div>
          <div className="mb-2 flex justify-between text-xs">
            <span className="text-[11px] font-semibold uppercase tracking-[1.1px] text-[#969696]">
              Road Grade (<span className="normal-case">α</span>)
            </span>
            <span className="font-mono font-semibold tabular-nums text-white">
              {gradeDeg.toFixed(1)}°
            </span>
          </div>
          <input
            aria-label="Road Grade" type="range" min={-15} max={20} step={0.5}
            value={Number(gradeDeg.toFixed(1))}
            onChange={(e) => onChangeInputs({ ...inputs, roadGradeRad: (Number(e.target.value) * Math.PI) / 180 })}
            style={{ '--slider-accent': '#03904a' } as CSSProperties}
            className="sim-slider"
          />
        </div>
      </div>

      {/* Collapsible SI Overrides (including Tire Grip mu) */}
      <div className="border border-[#303030] bg-[#262626] p-4">
        <button
          type="button"
          onClick={() => setShowOverrides((prev) => !prev)}
          className="flex w-full items-center justify-between text-[11px] font-semibold uppercase tracking-[1.1px] text-[#969696] hover:text-white"
        >
          <span>Parameter Overrides (SI)</span>
          <span className="font-mono text-sm text-white">{showOverrides ? '−' : '+'}</span>
        </button>

        {showOverrides && (
          <div className="mt-3 space-y-3 border-t border-[#303030] pt-3 text-xs">
            {OVERRIDE_FIELDS.map((field) => {
              const value = overrides[field.key] ?? activePreset[field.key] ?? field.fallback;
              return (
                <div key={field.key}>
                  <div className="mb-1.5 flex justify-between">
                    <span className="text-[#969696]">{field.label}</span>
                    <span className="font-mono tabular-nums text-white">
                      {value.toFixed(field.decimals)}
                      {field.unit ? ` ${field.unit}` : ''}
                    </span>
                  </div>
                  <input
                    aria-label={field.label} type="range" min={field.min} max={field.max} step={field.step}
                    value={value} onChange={(e) => updateOverride(field.key, Number(e.target.value))}
                    style={{ '--slider-accent': modeAccentHex } as CSSProperties}
                    className="sim-slider"
                  />
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => onChangeInputs({ ...inputs, overrides: undefined })}
              className="w-full border border-[#3d3d3d] bg-[#202020] py-2 text-[11px] font-bold uppercase tracking-[1.2px] text-white transition hover:border-white"
            >
              Reset Overrides
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
