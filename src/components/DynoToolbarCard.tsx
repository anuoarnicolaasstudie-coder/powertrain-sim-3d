import { useRef } from 'react';
import type { PerformanceBenchmarks } from '../hooks/useBenchmarks';
import { useToolbarRoving } from '../hooks/useToolbarRoving';
import { BenchmarkStrip } from './BenchmarkStrip';

interface DynoToolbarCardProps {
  isIce: boolean;
  turboEnabled: boolean;
  paused: boolean;
  timeScale: number;
  dynoPullActive: boolean;
  hardBrakeActive: boolean;
  benchmarks: PerformanceBenchmarks;
  onTogglePaused: () => void;
  onResetSpeed: () => void;
  onResetThermal: () => void;
  onToggleDynoPull: () => void;
  onToggleHardBrake: () => void;
  onChangeTimeScale: (scale: number) => void;
}

const TIME_SCALES = [0.1, 0.25, 1];

export function DynoToolbarCard({
  isIce,
  turboEnabled,
  paused,
  timeScale,
  dynoPullActive,
  hardBrakeActive,
  benchmarks,
  onTogglePaused,
  onResetSpeed,
  onResetThermal,
  onToggleDynoPull,
  onToggleHardBrake,
  onChangeTimeScale,
}: DynoToolbarCardProps) {
  const toolbarRef = useRef<HTMLDivElement>(null);
  useToolbarRoving(toolbarRef);

  return (
    <div className="space-y-2.5 border border-[#303030] bg-[#262626] p-3">
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label="Simulation playback and thermal controls"
        className="flex flex-wrap items-center justify-between gap-2"
      >
        <div role="group" aria-label="Playback and reset" className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={paused}
            onClick={onTogglePaused}
            className={`border px-2.5 py-1 text-[11px] font-bold uppercase tracking-[1.1px] transition ${
              paused
                ? 'border-[#03904a] bg-[#03904a] text-white hover:opacity-90'
                : 'border-[#3d3d3d] bg-[#202020] text-white hover:border-white'
            }`}
          >
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button
            type="button"
            onClick={onResetSpeed}
            className="border border-[#3d3d3d] bg-[#202020] px-2 py-1 font-mono text-[11px] font-medium text-white transition hover:border-white"
          >
            Zero Speed
          </button>
          <button
            type="button"
            onClick={onResetThermal}
            className="border border-[#3d3d3d] bg-[#202020] px-2 py-1 font-mono text-[11px] font-medium text-white transition hover:border-white"
          >
            Reset Thermal
          </button>
        </div>
        <span
          role="separator"
          aria-orientation="vertical"
          className="hidden h-5 border-l border-[#303030] sm:inline-block"
        />
        <div role="group" aria-label="Time scale" className="inline-flex border border-[#303030] bg-[#181818]">
          {TIME_SCALES.map((scale) => (
            <button
              key={scale}
              type="button"
              aria-pressed={timeScale === scale}
              onClick={() => onChangeTimeScale(scale)}
              className={`border-r border-[#303030] px-2 py-1 font-mono text-[11px] font-semibold transition last:border-r-0 ${
                timeScale === scale ? 'bg-white text-[#181818]' : 'text-[#969696] hover:text-white'
              }`}
            >
              {scale}x
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={onToggleDynoPull}
          aria-pressed={dynoPullActive}
          className={`flex flex-col items-start justify-between border px-2.5 py-2 text-left transition ${
            dynoPullActive
              ? 'border-[#f6e500] bg-[#b01e0a] text-white'
              : 'border-[#da291c] bg-[#da291c] text-white hover:bg-[#b01e0a]'
          }`}
        >
          <span className="text-[11px] font-bold uppercase tracking-[1.2px]">WOT DYNO PULL</span>
          <span className="font-mono text-[9px] tracking-[0.8px] opacity-90">
            {dynoPullActive ? 'ACTIVE · AUTO-SHIFT' : isIce ? 'G1→G6 LAUNCH' : '0→MAX LAUNCH'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleHardBrake}
          aria-pressed={hardBrakeActive}
          className={`flex flex-col items-start justify-between border px-2.5 py-2 text-left transition ${
            hardBrakeActive
              ? 'border-[#f6e500] bg-[#f13a2c] text-white'
              : 'border-[#3d3d3d] bg-[#202020] text-white hover:border-[#f13a2c]'
          }`}
        >
          <span className="text-[11px] font-bold uppercase tracking-[1.2px]">HARD BRAKE</span>
          <span className="font-mono text-[9px] tracking-[0.8px] text-[#969696]">
            {hardBrakeActive ? '100% PANIC STOP' : isIce ? 'HYD DISC TEST' : 'REGEN + DISC'}
          </span>
        </button>
      </div>

      <BenchmarkStrip benchmarks={benchmarks} turboEnabled={turboEnabled} />
    </div>
  );
}
