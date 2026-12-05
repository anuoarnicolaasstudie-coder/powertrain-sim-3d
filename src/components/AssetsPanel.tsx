import { useRef } from 'react';
import {
  MODEL_SLOT_LIST,
  type CustomAssetEntry,
  type HybridModelValidation,
  type ModelSlotId,
} from '../scene/assets/modelRegistry';

interface AssetsPanelProps {
  customAssets: Partial<Record<ModelSlotId, CustomAssetEntry>>;
  assetReports: Partial<Record<ModelSlotId, HybridModelValidation | null>>;
  onLoadFile: (slot: ModelSlotId, file: File) => void;
  onUpdateTransform: (slot: ModelSlotId, patch: Partial<Pick<CustomAssetEntry, 'scale' | 'offsetY'>>) => void;
  onResetSlot: (slot: ModelSlotId) => void;
}

export function AssetsPanel({
  customAssets,
  assetReports,
  onLoadFile,
  onUpdateTransform,
  onResetSlot,
}: AssetsPanelProps) {
  const inputRefs = useRef<Partial<Record<ModelSlotId, HTMLInputElement | null>>>({});

  const handleDrop = (slot: ModelSlotId, e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) onLoadFile(slot, file);
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="border border-[#303030] bg-[#202020] p-3">
        <div className="text-[11px] font-semibold uppercase tracking-[1.1px] text-white">
          Hybrid Blender (.glb) Studio
        </div>
        <p className="mt-1 text-[#969696]">
          Drop metric-scaled Blender .glb exports (+X fwd, +Y up) into any slot to override
          procedural geometry with live kinematics. Missing files stay procedural with zero errors.
        </p>
      </div>

      {MODEL_SLOT_LIST.map((slot) => {
        const entry = customAssets[slot.id];
        const report = assetReports[slot.id];

        return (
          <div key={slot.id} className="space-y-3 border border-[#303030] bg-[#262626] p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-[0.8px] text-white">
                  {slot.label}
                </div>
                <div className="font-mono text-[10px] text-[#8f8f8f]">{slot.defaultPath}</div>
              </div>
              <span
                className={`border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                  entry
                    ? report?.valid
                      ? 'border-[#03904a] bg-[#03904a]/15 text-[#03904a]'
                      : 'border-[#f6e500] bg-[#f6e500]/10 text-[#f6e500]'
                    : 'border-[#3d3d3d] bg-[#202020] text-[#969696]'
                }`}
              >
                {entry ? (report?.valid ? 'GLB ACTIVE' : 'PARTIAL') : 'PROCEDURAL'}
              </span>
            </div>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => handleDrop(slot.id, e)}
              className="flex flex-wrap items-center justify-between gap-2 border border-dashed border-[#3d3d3d] bg-[#181818] p-2.5"
            >
              <span className="truncate font-mono text-[11px] text-[#969696]">
                {entry ? entry.fileName : 'Drop .glb / .gltf here'}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => inputRefs.current[slot.id]?.click()}
                  className="border border-[#303030] bg-[#262626] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[1px] text-white transition hover:border-white"
                >
                  Browse
                </button>
                {entry && (
                  <button
                    type="button"
                    onClick={() => onResetSlot(slot.id)}
                    className="border border-[#da291c] bg-[#da291c]/15 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[1px] text-[#f13a2c] transition hover:bg-[#da291c]/25"
                  >
                    Reset
                  </button>
                )}
              </div>
              <input
                ref={(el) => {
                  inputRefs.current[slot.id] = el;
                }}
                type="file"
                accept=".glb,.gltf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onLoadFile(slot.id, file);
                  e.target.value = '';
                }}
              />
            </div>

            {entry && (
              <div className="grid grid-cols-2 gap-3 border-t border-[#303030] pt-2.5">
                <div>
                  <div className="mb-1 flex justify-between font-mono text-[10px] text-[#969696]">
                    <span>SCALE</span>
                    <span className="tabular-nums text-white">{entry.scale.toFixed(2)}x</span>
                  </div>
                  <input
                    aria-label={`${slot.label} Scale`}
                    type="range"
                    min={0.2}
                    max={3.0}
                    step={0.05}
                    value={entry.scale}
                    onChange={(e) => onUpdateTransform(slot.id, { scale: Number(e.target.value) })}
                    className="sim-slider"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between font-mono text-[10px] text-[#969696]">
                    <span>OFFSET Y</span>
                    <span className="tabular-nums text-white">{entry.offsetY.toFixed(2)} m</span>
                  </div>
                  <input
                    aria-label={`${slot.label} Y Offset`}
                    type="range"
                    min={-0.5}
                    max={0.5}
                    step={0.02}
                    value={entry.offsetY}
                    onChange={(e) =>
                      onUpdateTransform(slot.id, { offsetY: Number(e.target.value) })
                    }
                    className="sim-slider"
                  />
                </div>
              </div>
            )}

            {report && (
              <div className="space-y-1.5 border-t border-[#303030] pt-2 text-[11px]">
                {report.error ? (
                  <div className="border border-[#f13a2c] bg-[#f13a2c]/10 p-2 text-[#f13a2c]">
                    {report.error}
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between font-mono text-[10px] text-[#969696]">
                      <span>TRIANGLES</span>
                      <span className="tabular-nums text-white">
                        {report.triangleCount.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {slot.requiredNodes.map((nodeName) => {
                        const found = report.foundNodes.includes(nodeName);
                        return (
                          <span
                            key={nodeName}
                            className={`border px-1.5 py-0.5 font-mono text-[10px] ${
                              found
                                ? 'border-[#03904a] bg-[#03904a]/15 text-[#03904a]'
                                : 'border-[#f13a2c]/60 bg-[#f13a2c]/10 text-[#f13a2c]'
                            }`}
                          >
                            {found ? '✓' : '×'} {nodeName}
                          </span>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
