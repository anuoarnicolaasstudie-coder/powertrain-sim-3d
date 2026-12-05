import { useState } from 'react';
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
  key: keyof SimOverrides;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  decimals: number;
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

  const gradeDeg = (inputs.roadGradeRad * 180) / Math.PI;
  const overrides = inputs.overrides ?? {};

  const updateOverride = (key: keyof SimOverrides, value: number | undefined) => {
    onChangeInputs({ ...inputs, overrides: { ...overrides, [key]: value } });
  };

  return (
    <div className="space-y-4 text-sm">
      <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-900/70 p-3">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="preset-select" className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Vehicle Preset
          </label>
          <div className="inline-flex rounded-md border border-slate-700 bg-slate-950 p-0.5 text-xs">
            {(['ICE', 'EV'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onQuickModeSwitch(m)}
                className={`rounded px-2.5 py-1 font-semibold transition ${
                  activePreset.mode === m
                    ? m === 'ICE'
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-sky-500/20 text-sky-300'
                    : 'text-slate-400 hover:text-slate-200'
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
          className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
        >
          {presets.map((p) => (
            <option key={p.id} value={p.id}>
              [{p.mode}] {p.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/70 p-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePaused}
            className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
              paused
                ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/20 text-amber-300'
            }`}
          >
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button
            type="button"
            onClick={onResetSpeed}
            className="rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500"
          >
            Zero Speed (v = 0)
          </button>
        </div>
        <div className="flex items-center gap-1">
          <span className="mr-1 text-xs text-slate-400">Speed:</span>
          {TIME_SCALES.map((scale) => (
            <button
              key={scale}
              type="button"
              onClick={() => onChangeTimeScale(scale)}
              className={`rounded px-2 py-1 text-xs font-medium transition ${
                timeScale === scale
                  ? 'border border-sky-500/40 bg-sky-500/25 text-sky-300'
                  : 'border border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
              }`}
            >
              {scale}x
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4 rounded-lg border border-slate-800 bg-slate-900/70 p-3">
        <div>
          <div className="mb-1 flex justify-between text-xs">
            <span className="font-semibold text-slate-300">Throttle</span>
            <span className="font-mono text-sky-300">{Math.round(inputs.throttle * 100)}%</span>
          </div>
          <input
            aria-label="Throttle"
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(inputs.throttle * 100)}
            onChange={(e) => onChangeInputs({ ...inputs, throttle: Number(e.target.value) / 100 })}
            className="w-full accent-sky-400"
          />
        </div>

        <div>
          <div className="mb-1.5 flex justify-between text-xs">
            <span className="font-semibold text-slate-300">Gear Selection</span>
            <span className="font-mono text-amber-300">
              i_g = {(activePreset.gearRatios[inputs.gearIndex] ?? 1).toFixed(2)}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {activePreset.gearRatios.map((ratio, idx) => (
              <button
                key={`gear-${idx}`}
                type="button"
                onClick={() => onChangeInputs({ ...inputs, gearIndex: idx })}
                className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
                  inputs.gearIndex === idx
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
                }`}
              >
                {activePreset.gearRatios.length === 1 ? `1-Speed (${ratio.toFixed(1)})` : `G${idx + 1}`}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1 flex justify-between text-xs">
            <span className="font-semibold text-slate-300">Road Grade (α)</span>
            <span className="font-mono text-emerald-300">{gradeDeg.toFixed(1)}°</span>
          </div>
          <input
            aria-label="Road Grade"
            type="range"
            min={-15}
            max={20}
            step={0.5}
            value={Number(gradeDeg.toFixed(1))}
            onChange={(e) =>
              onChangeInputs({ ...inputs, roadGradeRad: (Number(e.target.value) * Math.PI) / 180 })
            }
            className="w-full accent-emerald-400"
          />
        </div>
      </div>

      <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
        <button
          type="button"
          onClick={() => setShowOverrides((prev) => !prev)}
          className="flex w-full items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-300"
        >
          <span>Parameter Overrides (SI)</span>
          <span>{showOverrides ? '−' : '+'}</span>
        </button>

        {showOverrides && (
          <div className="mt-3 space-y-3 border-t border-slate-800 pt-3 text-xs">
            {OVERRIDE_FIELDS.map((field) => {
              const value = overrides[field.key] ?? activePreset[field.key];
              return (
                <div key={field.key}>
                  <div className="mb-1 flex justify-between">
                    <span>{field.label}</span>
                    <span className="font-mono">
                      {value.toFixed(field.decimals)}
                      {field.unit ? ` ${field.unit}` : ''}
                    </span>
                  </div>
                  <input
                    aria-label={field.label}
                    type="range"
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    value={value}
                    onChange={(e) => updateOverride(field.key, Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => onChangeInputs({ ...inputs, overrides: undefined })}
              className="w-full rounded border border-slate-700 bg-slate-950 py-1.5 text-slate-300 hover:border-slate-500"
            >
              Reset Overrides to Preset Defaults
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
