import type { SimState, VehiclePreset } from '../types/powertrain';

interface TelemetryHeaderProps {
  activePreset: VehiclePreset;
  hudState: SimState;
}

export function TelemetryHeader({ activePreset, hudState }: TelemetryHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/90 px-4 py-2.5">
      <div className="flex items-center gap-2.5">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-6 w-6" />
        <div>
          <h1 className="text-sm font-bold tracking-tight text-white">Powertrain Sim 3D</h1>
          <p className="text-[11px] text-slate-400">{activePreset.name}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-xs">
        <div className="rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1">
          <span className="text-slate-400">Speed: </span>
          <span className="font-mono font-semibold text-emerald-300">
            {(hudState.speedMs * 3.6).toFixed(1)} km/h
          </span>
          <span className="ml-1 text-[11px] text-slate-500">
            ({hudState.speedMs.toFixed(1)} m/s)
          </span>
        </div>
        <div className="rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1">
          <span className="text-slate-400">RPM: </span>
          <span className="font-mono font-semibold text-sky-300">
            {hudState.engineRpm.toFixed(0)}
          </span>
        </div>
        <div className="rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1">
          <span className="text-slate-400">Power: </span>
          <span className="font-mono font-semibold text-amber-300">
            {(hudState.enginePowerW / 1000).toFixed(1)} kW
          </span>
        </div>
        <div className="rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1">
          <span className="text-slate-400">Accel: </span>
          <span className="font-mono font-semibold text-slate-100">
            {hudState.accelerationMs2.toFixed(2)} m/s²
          </span>
        </div>
      </div>
    </header>
  );
}
