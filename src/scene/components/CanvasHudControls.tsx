import { useRef } from 'react';
import { useToolbarRoving } from '../../hooks/useToolbarRoving';
import type { PowertrainMode } from '../../types/powertrain';
import { CAMERA_PRESET_LABELS, type CameraPresetId } from './CameraRig';

export type ChassisViewMode = 'off' | 'xray' | 'solid';

interface CanvasHudControlsProps {
  mode: PowertrainMode;
  hasTurbo: boolean;
  activeCam: CameraPresetId;
  cutaway: boolean;
  exploded: boolean;
  chassisMode: ChassisViewMode;
  onSelectCamera: (id: CameraPresetId) => void;
  onToggleCutaway: () => void;
  onToggleExploded: () => void;
  onChangeChassisMode: (next: ChassisViewMode) => void;
}

const CHASSIS_MODES: ReadonlyArray<[ChassisViewMode, string]> = [
  ['off', 'Off'],
  ['xray', 'X-Ray'],
  ['solid', 'Solid'],
];

const FOCUS_RING =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#f6e500] focus-visible:outline-offset-[-2px]';

export function CanvasHudControls({
  mode,
  hasTurbo,
  activeCam,
  cutaway,
  exploded,
  chassisMode,
  onSelectCamera,
  onToggleCutaway,
  onToggleExploded,
  onChangeChassisMode,
}: CanvasHudControlsProps) {
  const toolbarRef = useRef<HTMLDivElement>(null);
  useToolbarRoving(toolbarRef);
  const visibleCameras = CAMERA_PRESET_LABELS.filter(([id]) => id !== 'turbo' || (mode === 'ICE' && hasTurbo));

  return (
    <>
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label="3D Viewport Camera and View Modes"
        className="pointer-events-auto absolute top-2.5 left-2.5 right-2.5 flex flex-wrap items-center gap-1.5 sm:top-3.5 sm:left-3.5 sm:right-3.5"
      >
        <div className="inline-flex items-center border border-[#303030] bg-[#181818]/92 backdrop-blur-sm">
          {visibleCameras.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={activeCam === id}
              onClick={() => onSelectCamera(id)}
              className={`border-r border-[#303030] px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.9px] transition last:border-r-0 sm:px-2.5 sm:py-1.5 ${FOCUS_RING} ${
                activeCam === id
                  ? 'bg-[#da291c] text-white'
                  : 'text-[#969696] hover:bg-[#262626] hover:text-white'
              }`}
            >
              {id === 'valvetrain' && mode === 'EV' ? 'Inverter' : label}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center border border-[#303030] bg-[#181818]/92 backdrop-blur-sm">
          <button
            type="button"
            onClick={onToggleCutaway}
            aria-pressed={cutaway}
            className={`border-r border-[#303030] px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.9px] transition sm:px-2.5 sm:py-1.5 ${FOCUS_RING} ${
              cutaway ? 'bg-[#262626] text-white' : 'text-[#969696] hover:bg-[#202020] hover:text-white'
            }`}
          >
            Cutaway
          </button>
          <button
            type="button"
            onClick={onToggleExploded}
            aria-pressed={exploded}
            className={`px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.9px] transition sm:px-2.5 sm:py-1.5 ${FOCUS_RING} ${
              exploded ? 'bg-[#262626] text-[#f6e500]' : 'text-[#969696] hover:bg-[#202020] hover:text-white'
            }`}
          >
            Exploded
          </button>
        </div>

        <div
          role="group"
          aria-label="Chassis Rig Overlay Mode"
          className="inline-flex items-center border border-[#303030] bg-[#181818]/92 backdrop-blur-sm"
        >
          <span className="border-r border-[#303030] px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.9px] text-[#8f8f8f] sm:py-1.5">
            Chassis
          </span>
          {CHASSIS_MODES.map(([m, label]) => (
            <button
              key={m}
              type="button"
              aria-pressed={chassisMode === m}
              onClick={() => onChangeChassisMode(m)}
              className={`border-r border-[#303030] px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.9px] transition last:border-r-0 sm:py-1.5 ${FOCUS_RING} ${
                chassisMode === m
                  ? m === 'off'
                    ? 'bg-[#262626] text-white'
                    : m === 'xray'
                      ? 'bg-[#4c98b9] text-white'
                      : 'bg-[#da291c] text-white'
                  : 'text-[#969696] hover:bg-[#262626] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="pointer-events-none absolute right-3 bottom-3 hidden border border-[#303030] bg-[#181818]/90 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[1px] text-[#03904a] sm:block sm:right-4 sm:bottom-4">
        B-REP CAD · STEP / GLB · CLICK PART TO INSPECT · {__APP_VERSION__}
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
