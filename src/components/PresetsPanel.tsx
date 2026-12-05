import { useRef, useState } from 'react';
import { validatePreset } from '../presets';
import type { SimOverrides, VehiclePreset } from '../types/powertrain';

interface PresetsPanelProps {
  activePreset: VehiclePreset;
  customPresets: VehiclePreset[];
  overrides?: SimOverrides;
  onImportPreset: (preset: VehiclePreset) => void;
  onDeleteCustomPreset: (presetId: string) => void;
}

export function PresetsPanel({
  activePreset,
  customPresets,
  overrides,
  onImportPreset,
  onDeleteCustomPreset,
}: PresetsPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    setImportSuccess(null);
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const result = validatePreset(parsed);
      if (!result.ok) {
        setImportError(result.errors.join(' '));
        return;
      }
      onImportPreset(result.preset);
      setImportSuccess(`Imported "${result.preset.name}" successfully.`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to parse JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleExportActive = () => {
    const merged: VehiclePreset = {
      ...activePreset,
      massKg: overrides?.massKg ?? activePreset.massKg,
      finalDriveRatio: overrides?.finalDriveRatio ?? activePreset.finalDriveRatio,
      dragCoeff: overrides?.dragCoeff ?? activePreset.dragCoeff,
      frontalAreaM2: overrides?.frontalAreaM2 ?? activePreset.frontalAreaM2,
    };
    const blob = new Blob([JSON.stringify(merged, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${merged.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isCustomActive = customPresets.some((p) => p.id === activePreset.id);
  const isIce = activePreset.mode === 'ICE';

  return (
    <div className="space-y-3.5 text-xs">
      {/* Active preset metadata */}
      <div className="space-y-2.5 rounded-xl border border-white/8 bg-[#111317] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-zinc-100">{activePreset.name}</h3>
          <span
            className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${
              isIce
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                : 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300'
            }`}
          >
            {activePreset.mode}
          </span>
        </div>
        <p className="text-zinc-400">
          <span className="font-semibold text-zinc-300">Source:</span>{' '}
          {activePreset.sourceCitation || 'None'}
        </p>
        <p className="leading-relaxed text-zinc-300">{activePreset.notes || 'No notes provided.'}</p>

        <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
          <div className="rounded-lg border border-white/6 bg-[#181b21] p-2">
            <span className="text-zinc-500">Mass: </span>
            <span className="font-mono tabular-nums text-zinc-100">{activePreset.massKg} kg</span>
          </div>
          <div className="rounded-lg border border-white/6 bg-[#181b21] p-2">
            <span className="text-zinc-500">Wheel r_w: </span>
            <span className="font-mono tabular-nums text-zinc-100">
              {activePreset.wheelRadiusM} m
            </span>
          </div>
          <div className="rounded-lg border border-white/6 bg-[#181b21] p-2">
            <span className="text-zinc-500">Eff η_t: </span>
            <span className="font-mono tabular-nums text-zinc-100">
              {(activePreset.drivelineEfficiency * 100).toFixed(0)}%
            </span>
          </div>
          <div className="rounded-lg border border-white/6 bg-[#181b21] p-2">
            <span className="text-zinc-500">RPM: </span>
            <span className="font-mono tabular-nums text-zinc-100">
              {activePreset.idleRpm}–{activePreset.redlineRpm}
            </span>
          </div>
        </div>
      </div>

      {/* JSON Import / Export */}
      <div className="space-y-2.5 rounded-xl border border-white/8 bg-[#111317] p-3.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          Course Preset JSON Import / Export
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 font-semibold text-sky-300 transition hover:bg-sky-500/25"
          >
            Import Preset JSON
          </button>
          <button
            type="button"
            onClick={handleExportActive}
            className="rounded-lg border border-white/10 bg-[#181b21] px-3 py-1.5 font-semibold text-zinc-200 transition hover:border-white/20 hover:text-white"
          >
            Export Active JSON
          </button>
          {isCustomActive && (
            <button
              type="button"
              onClick={() => onDeleteCustomPreset(activePreset.id)}
              className="rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1.5 font-semibold text-red-300 transition hover:bg-red-500/25"
            >
              Delete Custom Preset
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={handleFileChange}
          className="hidden"
        />

        {importError && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-2 text-red-300">
            Invalid preset: {importError}
          </div>
        )}
        {importSuccess && (
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-2 text-emerald-300">
            {importSuccess}
          </div>
        )}
      </div>

      {customPresets.length > 0 && (
        <div className="rounded-xl border border-white/8 bg-[#111317] p-3.5">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Saved Custom Presets ({customPresets.length})
          </div>
          <ul className="space-y-1.5">
            {customPresets.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between rounded-lg border border-white/6 bg-[#181b21] px-2.5 py-1.5"
              >
                <span className="text-zinc-200">
                  [{p.mode}] {p.name}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteCustomPreset(p.id)}
                  className="text-red-400 hover:text-red-300"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
