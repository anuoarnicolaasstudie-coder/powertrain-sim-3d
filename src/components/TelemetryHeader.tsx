import type { SimState, VehiclePreset } from '../types/powertrain';

interface TelemetryHeaderProps {
  activePreset: VehiclePreset;
  hudState: SimState;
}

const LED_COUNT = 12;

export function TelemetryHeader({ activePreset, hudState }: TelemetryHeaderProps) {
  const rpmRatio = Math.max(0, Math.min(1, hudState.engineRpm / Math.max(1, activePreset.redlineRpm)));
  const litLeds = Math.round(rpmRatio * LED_COUNT);
  const atRedline = hudState.revLimited || rpmRatio >= 0.95;

  const isIce = activePreset.mode === 'ICE';

  return (
    <header className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-white/10 bg-[#0d0f13] px-4 py-1.5">
      <div className="flex items-center gap-2.5">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-5 w-5" />
        <div className="flex items-center gap-2">
          <h1 className="text-sm font-bold tracking-tight text-white">Powertrain Sim 3D</h1>
          <span
            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider ${
              isIce
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                : 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300'
            }`}
          >
            {activePreset.mode}
          </span>
          <span className="hidden text-xs text-zinc-400 sm:inline">{activePreset.name}</span>
        </div>
      </div>

      {/* Live 12-segment motorsport RPM shift-light LED bar */}
      <div
        className="flex items-center gap-2"
        aria-label={`RPM shift indicator ${Math.round(rpmRatio * 100)}%`}
      >
        <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#090a0c] px-2 py-1.5">
          {Array.from({ length: LED_COUNT }, (_, idx) => {
            const isLit = idx < litLeds;
            let colorClass = 'bg-zinc-800';
            if (isLit) {
              if (idx < 6) {
                colorClass = 'bg-emerald-400 shadow-[0_0_6px_#34d399]';
              } else if (idx < 9) {
                colorClass = 'bg-amber-400 shadow-[0_0_6px_#fbbf24]';
              } else {
                colorClass = `bg-red-500 shadow-[0_0_8px_#ef4444] ${atRedline ? 'animate-pulse' : ''}`;
              }
            }
            return <span key={`led-${idx}`} className={`h-2 w-2 rounded-full transition-colors ${colorClass}`} />;
          })}
        </div>
      </div>

      {/* Tabular monospaced telemetry strip with fixed min-widths (zero jitter at 150+ km/h & 14k RPM) */}
      <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs tabular-nums">
        <div className="flex min-w-[118px] items-center justify-between gap-2 rounded border border-white/8 bg-[#111317] px-2 py-1 xl:min-w-[184px]">
          <span className="text-[10px] uppercase text-zinc-500">SPD</span>
          <span>
            <span className="font-semibold text-emerald-300">
              {(hudState.speedMs * 3.6).toFixed(1)}
            </span>
            <span className="text-[10px] text-zinc-400"> km/h</span>
            <span className="ml-1 hidden text-[10px] text-zinc-500 xl:inline">
              ({hudState.speedMs.toFixed(1)} m/s)
            </span>
          </span>
        </div>

        <div className="flex min-w-[90px] items-center justify-between gap-2 rounded border border-white/8 bg-[#111317] px-2 py-1">
          <span className="text-[10px] uppercase text-zinc-500">RPM</span>
          <span className={`font-semibold ${atRedline ? 'text-red-400' : 'text-sky-300'}`}>
            {hudState.engineRpm.toFixed(0)}
          </span>
        </div>

        <div className="hidden min-w-[102px] items-center justify-between gap-2 rounded border border-white/8 bg-[#111317] px-2 py-1 sm:flex">
          <span className="text-[10px] uppercase text-zinc-500">TRQ</span>
          <span>
            <span className="font-semibold text-cyan-300">
              {hudState.engineTorqueNm.toFixed(0)}
            </span>
            <span className="text-[10px] text-zinc-400"> N·m</span>
          </span>
        </div>

        <div className="flex min-w-[104px] items-center justify-between gap-2 rounded border border-white/8 bg-[#111317] px-2 py-1">
          <span className="text-[10px] uppercase text-zinc-500">PWR</span>
          <span>
            <span className="font-semibold text-amber-300">
              {(hudState.enginePowerW / 1000).toFixed(1)}
            </span>
            <span className="text-[10px] text-zinc-400"> kW</span>
          </span>
        </div>

        <div className="flex min-w-[116px] items-center justify-between gap-2 rounded border border-white/8 bg-[#111317] px-2 py-1">
          <span className="text-[10px] uppercase text-zinc-500">ACC</span>
          <span>
            <span className="font-semibold text-zinc-100">
              {hudState.accelerationMs2.toFixed(2)}
            </span>
            <span className="text-[10px] text-zinc-400"> m/s²</span>
          </span>
        </div>
      </div>
    </header>
  );
}
