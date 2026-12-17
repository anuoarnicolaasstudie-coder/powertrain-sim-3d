import type { PowertrainMode } from '../../types/powertrain';
import { CAMERA_PRESET_LABELS, type CameraPresetId } from './CameraRig';

interface CanvasHudControlsProps {
  mode: PowertrainMode;
  activeCam: CameraPresetId;
  cutaway: boolean;
  exploded: boolean;
  onSelectCamera: (id: CameraPresetId) => void;
  onToggleCutaway: () => void;
  onToggleExploded: () => void;
}

export function CanvasHudControls({
  mode,
  activeCam,
  cutaway,
  exploded,
  onSelectCamera,
  onToggleCutaway,
  onToggleExploded,
}: CanvasHudControlsProps) {
  return (
    <>
      <div className="pointer-events-auto absolute top-2.5 left-2.5 right-2.5 flex flex-wrap items-center gap-1.5 sm:top-4 sm:left-4 sm:gap-2">
        <div className="inline-flex items-center border border-[#303030] bg-[#181818]/90 backdrop-blur-sm">
          {CAMERA_PRESET_LABELS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onSelectCamera(id)}
              className={`border-r border-[#303030] px-2 py-1 text-[10px] font-semibold uppercase tracking-[1px] transition last:border-r-0 sm:px-3 sm:py-1.5 sm:text-[11px] sm:tracking-[1.1px] ${
                activeCam === id
                  ? 'bg-[#da291c] text-white'
                  : 'text-[#969696] hover:bg-[#262626] hover:text-white'
              }`}
            >
              {id === 'valvetrain' && mode === 'EV' ? 'Inverter' : label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onToggleCutaway}
          aria-pressed={cutaway}
          className={`border px-2 py-1 text-[10px] font-semibold uppercase tracking-[1px] backdrop-blur-sm transition sm:px-3 sm:py-1.5 sm:text-[11px] sm:tracking-[1.1px] ${
            cutaway
              ? 'border-white bg-[#262626]/95 text-white'
              : 'border-[#303030] bg-[#181818]/90 text-[#969696] hover:border-[#3d3d3d] hover:text-white'
          }`}
        >
          Cutaway
        </button>

        <button
          type="button"
          onClick={onToggleExploded}
          aria-pressed={exploded}
          className={`border px-2 py-1 text-[10px] font-semibold uppercase tracking-[1px] backdrop-blur-sm transition sm:px-3 sm:py-1.5 sm:text-[11px] sm:tracking-[1.1px] ${
            exploded
              ? 'border-[#f6e500] bg-[#262626]/95 text-[#f6e500]'
              : 'border-[#303030] bg-[#181818]/90 text-[#969696] hover:border-[#3d3d3d] hover:text-white'
          }`}
        >
          Exploded
        </button>
      </div>

      <div className="pointer-events-none absolute right-3 bottom-3 hidden border border-[#303030] bg-[#181818]/90 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[1px] text-[#03904a] sm:block sm:right-4 sm:bottom-4">
        B-REP CAD · STEP / GLB · CLICK PART TO INSPECT
      </div>
      <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-3.5 border border-[#303030] bg-[#181818]/90 px-3 py-2 text-[11px] leading-normal text-[#969696] backdrop-blur-sm sm:bottom-4 sm:left-4">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 bg-[#03904a]" />
          <span className="font-mono text-white">
            F<sub>t</sub> (+X)
          </span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 bg-[#4c98b9]" />
          <span className="font-mono text-white">
            F<sub>brake</sub> (−X)
          </span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 bg-[#f13a2c]" />
          <span className="font-mono text-white">
            F<sub>res</sub> (−X)
          </span>
        </span>
      </div>
    </>
  );
}
