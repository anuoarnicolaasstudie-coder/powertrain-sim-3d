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

  return (
    <div className="space-y-4 text-xs">
      {/* Active preset metadata */}
      <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-900/70 p-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-100">{activePreset.name}</h3>
          <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-sky-300">
            {activePreset.mode}
          </span>
        </div>
        <p className="text-slate-400">
          <span className="font-semibold text-slate-300">Source:</span>{' '}
          {activePreset.sourceCitation || 'None'}
        </p>
        <p className="text-slate-300">{activePreset.notes || 'No notes provided.'}</p>

        <div className="grid grid-cols-2 gap-2 pt-2 text-[11px]">
          <div className="rounded border border-slate-800 bg-slate-950 p-2">
            Mass: <span className="font-mono text-slate-100">{activePreset.massKg} kg</span>
          </div>
          <div className="rounded border border-slate-800 bg-slate-950 p-2">
            Wheel Radius: <span className="font-mono text-slate-100">{activePreset.wheelRadiusM} m</span>
          </div>
          <div className="rounded border border-slate-800 bg-slate-950 p-2">
            Efficiency η_t:{' '}
            <span className="font-mono text-slate-100">
              {(activePreset.drivelineEfficiency * 100).toFixed(0)}%
            </span>
          </div>
          <div className="rounded border border-slate-800 bg-slate-950 p-2">
            RPM Range:{' '}
            <span className="font-mono text-slate-100">
              {activePreset.idleRpm}–{activePreset.redlineRpm}
            </span>
          </div>
        </div>
      </div>

      {/* JSON Import / Export */}
      <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-900/70 p-3">
        <div className="font-semibold uppercase tracking-wide text-slate-400">
          Course Preset JSON Import / Export
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-md border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 font-semibold text-sky-300 hover:bg-sky-500/25"
          >
            Import Preset JSON
          </button>
          <button
            type="button"
            onClick={handleExportActive}
            className="rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 font-semibold text-slate-200 hover:border-slate-500"
          >
            Export Active JSON
          </button>
          {isCustomActive && (
            <button
              type="button"
              onClick={() => onDeleteCustomPreset(activePreset.id)}
              className="rounded-md border border-red-500/40 bg-red-500/15 px-3 py-1.5 font-semibold text-red-300 hover:bg-red-500/25"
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
          <div className="rounded border border-red-500/40 bg-red-500/10 p-2 text-red-300">
            Invalid preset: {importError}
          </div>
        )}
        {importSuccess && (
          <div className="rounded border border-emerald-500/40 bg-emerald-500/10 p-2 text-emerald-300">
            {importSuccess}
          </div>
        )}
      </div>

      {customPresets.length > 0 && (
        <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
          <div className="mb-2 font-semibold uppercase tracking-wide text-slate-400">
            Saved Custom Presets ({customPresets.length})
          </div>
          <ul className="space-y-1">
            {customPresets.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between rounded border border-slate-800 bg-slate-950 px-2.5 py-1.5"
              >
                <span className="text-slate-200">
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
