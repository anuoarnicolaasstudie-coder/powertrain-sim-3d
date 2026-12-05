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
  key: keyof SimOverrides; label: string; unit: string; min: number; max: number; step: number; decimals: number;
}> = [
  { key: 'massKg', label: 'Mass m (kg)', unit: 'kg', min: 600, max: 3500, step: 25, decimals: 0 },
  { key: 'finalDriveRatio', label: 'Final Drive i_f', unit: '', min: 2.0, max: 12.0, step: 0.1, decimals: 2 },
  { key: 'dragCoeff', label: 'Drag Coeff C_d', unit: '', min: 0.15, max: 0.65, step: 0.01, decimals: 2 },
  { key: 'frontalAreaM2', label: 'Frontal Area A (m²)', unit: 'm²', min: 1.4, max: 4.0, step: 0.05, decimals: 2 },
];

export function ControlPanel({
  presets, activePreset, inputs, paused, timeScale,
  onSelectPreset, onQuickModeSwitch, onChangeInputs,
  onTogglePaused, onResetSpeed, onChangeTimeScale,
}: ControlPanelProps) {
  const [showOverrides, setShowOverrides] = useState(false);

  const isIce = activePreset.mode === 'ICE';
  const modeAccentHex = isIce ? '#f59e0b' : '#38bdf8';
  const gradeDeg = (inputs.roadGradeRad * 180) / Math.PI;
  const overrides = inputs.overrides ?? {};

  const updateOverride = (key: keyof SimOverrides, value: number | undefined) => {
    onChangeInputs({ ...inputs, overrides: { ...overrides, [key]: value } });
  };

  return (
    <div className="space-y-3.5 text-sm">
      {/* Powertrain & Preset */}
      <div className="space-y-2.5 rounded-xl border border-white/8 bg-[#111317] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="preset-select" className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Vehicle Preset
          </label>
          <div className="inline-flex rounded-lg border border-white/10 bg-[#090a0c] p-0.5 text-[11px]">
            {(['ICE', 'EV'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onQuickModeSwitch(m)}
                className={`rounded-md px-2.5 py-1 font-mono font-semibold transition ${
                  activePreset.mode === m
                    ? m === 'ICE'
                      ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40'
                      : 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/40'
                    : 'text-zinc-500 hover:text-zinc-200'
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
          className="w-full rounded-lg border border-white/10 bg-[#090a0c] px-3 py-2 text-xs font-medium text-zinc-100 focus:border-sky-400/60 focus:outline-none"
        >
          {presets.map((p) => (
            <option key={p.id} value={p.id}>
              [{p.mode}] {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* Dyno Playback & Time Scale */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#111317] p-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePaused}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              paused
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
            }`}
          >
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button
            type="button"
            onClick={onResetSpeed}
            className="rounded-lg border border-white/10 bg-[#181b21] px-2.5 py-1.5 font-mono text-[11px] font-medium text-zinc-200 hover:border-white/20 hover:text-white"
          >
            Zero Speed (v = 0)
          </button>
        </div>
        <div className="inline-flex items-center gap-0.5 rounded-lg border border-white/8 bg-[#090a0c] p-0.5">
          {TIME_SCALES.map((scale) => (
            <button
              key={scale}
              type="button"
              onClick={() => onChangeTimeScale(scale)}
              className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition ${
                timeScale === scale
                  ? 'bg-[#181b21] text-sky-300 ring-1 ring-white/10'
                  : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              {scale}x
            </button>
          ))}
        </div>
      </div>

      {/* Primary Driver Inputs */}
      <div className="space-y-4 rounded-xl border border-white/8 bg-[#111317] p-3.5">
        <div>
          <div className="mb-2 flex justify-between text-xs">
            <span className="font-semibold text-zinc-300">Throttle Position</span>
            <span className="font-mono font-semibold tabular-nums" style={{ color: modeAccentHex }}>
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

        {/* Motorsport Shift-Gate Grid */}
        <div>
          <div className="mb-2 flex justify-between text-xs">
            <span className="font-semibold text-zinc-300">Transmission Gate</span>
            <span className="font-mono tabular-nums text-amber-300">
              i_g = {(activePreset.gearRatios[inputs.gearIndex] ?? 1).toFixed(2)}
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
                  className={`flex items-center justify-between rounded-lg border px-2.5 py-2 font-mono text-xs font-semibold transition ${
                    active
                      ? isIce
                        ? 'border-amber-400/60 bg-amber-500/15 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.18)]'
                        : 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200 shadow-[0_0_12px_rgba(56,189,248,0.18)]'
                      : 'border-white/8 bg-[#181b21] text-zinc-400 hover:border-white/15 hover:text-zinc-100'
                  }`}
                >
                  <span>{activePreset.gearRatios.length === 1 ? '1-Speed' : `G${idx + 1}`}</span>
                  <span className="text-[10px] opacity-70">{ratio.toFixed(2)}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="mb-2 flex justify-between text-xs">
            <span className="font-semibold text-zinc-300">Road Grade (α)</span>
            <span className="font-mono font-semibold tabular-nums text-emerald-300">
              {gradeDeg.toFixed(1)}°
            </span>
          </div>
          <input
            aria-label="Road Grade" type="range" min={-15} max={20} step={0.5}
            value={Number(gradeDeg.toFixed(1))}
            onChange={(e) => onChangeInputs({ ...inputs, roadGradeRad: (Number(e.target.value) * Math.PI) / 180 })}
            style={{ '--slider-accent': '#34d399' } as CSSProperties}
            className="sim-slider"
          />
        </div>
      </div>

      {/* Collapsible SI Overrides */}
      <div className="rounded-xl border border-white/8 bg-[#111317] p-3.5">
        <button
          type="button"
          onClick={() => setShowOverrides((prev) => !prev)}
          className="flex w-full items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-zinc-400 hover:text-zinc-200"
        >
          <span>Parameter Overrides (SI)</span>
          <span className="font-mono text-sm">{showOverrides ? '−' : '+'}</span>
        </button>

        {showOverrides && (
          <div className="mt-3 space-y-3 border-t border-white/8 pt-3 text-xs">
            {OVERRIDE_FIELDS.map((field) => {
              const value = overrides[field.key] ?? activePreset[field.key];
              return (
                <div key={field.key}>
                  <div className="mb-1.5 flex justify-between">
                    <span className="text-zinc-300">{field.label}</span>
                    <span className="font-mono tabular-nums text-zinc-100">
                      {value.toFixed(field.decimals)}
                      {field.unit ? ` ${field.unit}` : ''}
                    </span>
                  </div>
                  <input
                    aria-label={field.label} type="range" min={field.min} max={field.max} step={field.step}
                    value={value} onChange={(e) => updateOverride(field.key, Number(e.target.value))}
                    className="sim-slider"
                  />
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => onChangeInputs({ ...inputs, overrides: undefined })}
              className="w-full rounded-lg border border-white/10 bg-[#181b21] py-1.5 text-xs font-medium text-zinc-300 hover:border-white/20 hover:text-white"
            >
              Reset Overrides to Preset Defaults
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
