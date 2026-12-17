import { useRef, useState } from 'react';
import { validatePreset } from '../presets';
import type { SimOverrides, VehiclePreset } from '../types/powertrain';
import type {
  CustomAssetEntry,
  HybridModelValidation,
  ModelSlotId,
} from '../scene/assets/modelRegistry';
import { AssetsPanel } from './AssetsPanel';

interface PresetsPanelProps {
  activePreset: VehiclePreset;
  customPresets: VehiclePreset[];
  overrides?: SimOverrides;
  customAssets: Partial<Record<ModelSlotId, CustomAssetEntry>>;
  assetReports: Partial<Record<ModelSlotId, HybridModelValidation | null>>;
  onImportPreset: (preset: VehiclePreset) => void;
  onDeleteCustomPreset: (presetId: string) => void;
  onLoadAssetFile: (slot: ModelSlotId, file: File) => void;
  onUpdateAssetTransform: (
    slot: ModelSlotId,
    patch: Partial<Pick<CustomAssetEntry, 'scale' | 'offsetY'>>,
  ) => void;
  onResetAssetSlot: (slot: ModelSlotId) => void;
}

export function PresetsPanel({
  activePreset, customPresets, overrides, customAssets, assetReports,
  onImportPreset, onDeleteCustomPreset, onLoadAssetFile,
  onUpdateAssetTransform, onResetAssetSlot,
}: PresetsPanelProps) {
  const [section, setSection] = useState<'presets' | 'assets'>('presets');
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
      tireFrictionCoeff: overrides?.tireFrictionCoeff ?? activePreset.tireFrictionCoeff,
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
    <div className="space-y-4 text-xs">
      {/* Sub-navigation: Vehicle Presets vs 3D Blender GLB Studio */}
      <div role="group" aria-label="Preset section" className="grid select-none grid-cols-2 border border-[#303030] bg-[#202020] text-[11px] font-semibold uppercase tracking-[1px]">
        <button
          type="button"
          aria-pressed={section === 'presets'}
          onClick={() => setSection('presets')}
          className={`border-r border-[#303030] py-2 transition ${
            section === 'presets' ? 'bg-[#da291c] text-white' : 'text-[#969696] hover:text-white'
          }`}
        >
          Vehicle Presets
        </button>
        <button
          type="button"
          aria-pressed={section === 'assets'}
          onClick={() => setSection('assets')}
          className={`py-2 transition ${
            section === 'assets' ? 'bg-[#da291c] text-white' : 'text-[#969696] hover:text-white'
          }`}
        >
          3D Models (GLB)
        </button>
      </div>

      {section === 'assets' ? (
        <AssetsPanel
          customAssets={customAssets}
          assetReports={assetReports}
          onLoadFile={onLoadAssetFile}
          onUpdateTransform={onUpdateAssetTransform}
          onResetSlot={onResetAssetSlot}
        />
      ) : (
        <>
          <div className="space-y-3 border border-[#303030] bg-[#262626] p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-white">{activePreset.name}</h3>
              <span
                className={`border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                  isIce
                    ? 'border-[#da291c] bg-[#da291c]/15 text-white'
                    : 'border-[#4c98b9] bg-[#4c98b9]/15 text-[#4c98b9]'
                }`}
              >
                {activePreset.mode} · {activePreset.drivetrainLayout ?? 'RWD'}
              </span>
            </div>
            <p className="text-[#969696]">
              <span className="font-semibold text-white">Source:</span>{' '}
              {activePreset.sourceCitation || 'None'}
            </p>
            <p className="leading-relaxed text-[#969696]">
              {activePreset.notes || 'No notes provided.'}
            </p>

            <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
              <div className="border border-[#303030] bg-[#202020] p-2">
                <span className="text-[#8f8f8f]">Mass: </span>
                <span className="font-mono tabular-nums text-white">{activePreset.massKg} kg</span>
              </div>
              <div className="border border-[#303030] bg-[#202020] p-2">
                <span className="text-[#8f8f8f]">
                  Wheel r<sub>w</sub>:{' '}
                </span>
                <span className="font-mono tabular-nums text-white">
                  {activePreset.wheelRadiusM} m
                </span>
              </div>
              <div className="border border-[#303030] bg-[#202020] p-2">
                <span className="text-[#8f8f8f]">
                  Eff η<sub>t</sub>:{' '}
                </span>
                <span className="font-mono tabular-nums text-white">
                  {(activePreset.drivelineEfficiency * 100).toFixed(0)}%
                </span>
              </div>
              <div className="border border-[#303030] bg-[#202020] p-2">
                <span className="text-[#8f8f8f]">Grip μ: </span>
                <span className="font-mono tabular-nums text-white">
                  {(activePreset.tireFrictionCoeff ?? 0.95).toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-3 border border-[#303030] bg-[#262626] p-4">
            <div className="text-[11px] font-semibold uppercase tracking-[1.1px] text-[#969696]">
              Course Preset JSON Import / Export
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="border border-[#da291c] bg-[#da291c] px-3 py-1.5 text-[11px] font-bold uppercase tracking-[1.2px] text-white transition hover:bg-[#b01e0a]"
              >
                Import JSON
              </button>
              <button
                type="button"
                onClick={handleExportActive}
                className="border border-[#3d3d3d] bg-[#202020] px-3 py-1.5 text-[11px] font-bold uppercase tracking-[1.2px] text-white transition hover:border-white"
              >
                Export JSON
              </button>
              {isCustomActive && (
                <button
                  type="button"
                  onClick={() => onDeleteCustomPreset(activePreset.id)}
                  className="border border-[#f13a2c] bg-[#f13a2c]/15 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[1.2px] text-[#f13a2c]"
                >
                  Delete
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
              <div className="border border-[#f13a2c] bg-[#f13a2c]/10 p-2 text-[#f13a2c]">
                Invalid preset: {importError}
              </div>
            )}
            {importSuccess && (
              <div className="border border-[#03904a] bg-[#03904a]/15 p-2 text-[#03904a]">
                {importSuccess}
              </div>
            )}
          </div>

          {customPresets.length > 0 && (
            <div className="border border-[#303030] bg-[#262626] p-4">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-[1.1px] text-[#969696]">
                Saved Custom Presets ({customPresets.length})
              </div>
              <ul className="space-y-1.5">
                {customPresets.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between border border-[#303030] bg-[#202020] px-2.5 py-1.5"
                  >
                    <span className="text-white">
                      [{p.mode}] {p.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteCustomPreset(p.id)}
                      className="text-[#f13a2c] hover:underline"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
