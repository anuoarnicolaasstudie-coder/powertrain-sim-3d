import type { PerformanceBenchmarks } from '../hooks/useBenchmarks';
import { batteryPowerFactor, motorTorqueFactor } from '../physics/evDerate';
import type { SimState, ThermalState, VehiclePreset } from '../types/powertrain';

interface TelemetryHeaderProps {
  activePreset: VehiclePreset;
  hudState: SimState;
  thermalState: ThermalState;
  benchmarks: PerformanceBenchmarks;
}

const LED_COUNT = 12;

/** Why the EV is short of power, or null when it is not limited. */
function describeEvLimit(socFactor: number, heatFactor: number): string | null {
  // An almost empty battery approaches the 5% floor without quite reaching it.
  if (socFactor < 0.01) return 'BATTERY EMPTY · RESET THERMAL TO RECHARGE';
  if (Math.min(socFactor, heatFactor) >= 1) return null;
  return socFactor <= heatFactor
    ? `LOW BATTERY · MAX ${Math.round(socFactor * 100)}% POWER`
    : `HOT MOTOR · MAX ${Math.round(heatFactor * 100)}% TORQUE`;
}

export function TelemetryHeader({
  activePreset,
  hudState,
  thermalState,
  benchmarks,
}: TelemetryHeaderProps) {
  const rpmRatio = Math.max(
    0,
    Math.min(1, hudState.engineRpm / Math.max(1, activePreset.redlineRpm)),
  );
  const litLeds = Math.round(rpmRatio * LED_COUNT);
  const atRedline = hudState.revLimited || rpmRatio >= 0.95;
  const isIce = activePreset.mode === 'ICE';
  const tb = hudState.turbo;
  const br = hudState.brakes;
  const cd = hudState.chassisDynamics;
  const pitchDeg = (cd.pitchRad * 180) / Math.PI;
  const frontPct = Math.round(cd.frontLoadFraction * 100);
  const rearPct = Math.round(cd.rearLoadFraction * 100);
  const discColor =
    br.discTempC >= 250
      ? 'text-[#f13a2c]'
      : br.discTempC >= 120
        ? 'text-[#f6e500]'
        : 'text-white';
  const socFactor = isIce ? 1 : batteryPowerFactor(thermalState.batterySoc);
  const heatFactor = isIce ? 1 : motorTorqueFactor(thermalState.coreTempC);
  const evLimitText = describeEvLimit(socFactor, heatFactor);
  const coreWarning = isIce ? thermalState.coreTempC > 105 : socFactor < 1;
  const peakG = Math.max(benchmarks.peakAccelG, benchmarks.peakBrakeG);

  return (
    <header className="select-none border-t-2 border-t-[#da291c] border-b border-b-[#303030] bg-[#181818] px-4 py-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <div className="flex items-center gap-3">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-5 w-5" />
          <div className="flex items-center gap-2.5">
            <h1 className="text-[14px] font-medium uppercase tracking-[1.2px] text-white">
              Powertrain Sim 3D
            </h1>
            <span
              className={`border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[1.1px] ${
                isIce
                  ? 'border-[#da291c] bg-[#da291c]/15 text-white'
                  : 'border-[#4c98b9] bg-[#4c98b9]/15 text-[#4c98b9]'
              }`}
            >
              {activePreset.mode}
            </span>
            <span className="hidden max-w-[185px] truncate text-xs text-[#969696] md:inline xl:max-w-none">
              {activePreset.name}
            </span>
          </div>
        </div>

        {/* F1-style 12-segment sharp RPM shift-light bar */}
        <div
          className="flex items-center gap-1 border border-[#303030] bg-[#202020] px-2 py-1.5"
          aria-label={`RPM shift indicator ${Math.round(rpmRatio * 100)}%`}
        >
          {Array.from({ length: LED_COUNT }, (_, idx) => {
            const isLit = idx < litLeds;
            let colorClass = 'bg-[#303030]';
            if (isLit) {
              if (idx < 6) colorClass = 'bg-[#03904a]';
              else if (idx < 9) colorClass = 'bg-[#f6e500]';
              else colorClass = `bg-[#da291c] ${atRedline ? 'animate-pulse' : ''}`;
            }
            return <span key={`led-${idx}`} className={`h-2 w-2.5 transition-colors ${colorClass}`} />;
          })}
        </div>

        {/* Primary SI telemetry spec cells */}
        <div className="grid w-full grid-cols-2 gap-1 font-mono text-xs tabular-nums sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          <div className="flex min-w-[100px] items-center justify-between gap-1.5 border border-[#303030] bg-[#202020] px-2 py-1">
            <span className="text-[10px] uppercase tracking-[0.8px] text-[#8f8f8f]">SPD</span>
            <span>
              <span className="font-semibold text-white">{(hudState.speedMs * 3.6).toFixed(1)}</span>
              <span className="text-[10px] text-[#969696]"> km/h</span>
            </span>
          </div>

          <div className="flex min-w-[80px] items-center justify-between gap-1.5 border border-[#303030] bg-[#202020] px-2 py-1">
            <span className="text-[10px] uppercase tracking-[0.8px] text-[#8f8f8f]">RPM</span>
            <span className={`font-semibold ${atRedline ? 'text-[#f13a2c]' : 'text-white'}`}>
              {hudState.engineRpm.toFixed(0)}
            </span>
          </div>

          <div className="hidden min-w-[94px] items-center justify-between gap-1.5 border border-[#303030] bg-[#202020] px-2 py-1 sm:flex">
            <span className="text-[10px] uppercase tracking-[0.8px] text-[#8f8f8f]">TRQ</span>
            <span>
              <span className="font-semibold text-[#4c98b9]">{hudState.engineTorqueNm.toFixed(0)}</span>
              <span className="text-[10px] text-[#969696]"> N·m</span>
            </span>
          </div>

          <div className="flex min-w-[94px] items-center justify-between gap-1.5 border border-[#303030] bg-[#202020] px-2 py-1">
            <span className="text-[10px] uppercase tracking-[0.8px] text-[#8f8f8f]">PWR</span>
            <span>
              <span className="font-semibold text-[#f6e500]">{(hudState.enginePowerW / 1000).toFixed(1)}</span>
              <span className="text-[10px] text-[#969696]"> kW</span>
            </span>
          </div>

          <div className="flex min-w-[100px] items-center justify-between gap-1.5 border border-[#303030] bg-[#202020] px-2 py-1">
            <span className="text-[10px] uppercase tracking-[0.8px] text-[#8f8f8f]">ACC</span>
            <span>
              <span className={`font-semibold ${hudState.tractionLimited ? 'text-[#f13a2c]' : 'text-white'}`}>
                {hudState.accelerationMs2.toFixed(2)}
              </span>
              <span className="text-[10px] text-[#969696]"> m/s²</span>
            </span>
          </div>

          <div className="hidden min-w-[80px] items-center justify-between gap-1.5 border border-[#303030] bg-[#202020] px-2 py-1 lg:flex">
            <span className="text-[10px] uppercase tracking-[0.8px] text-[#8f8f8f]">
              {isIce ? 'TMP' : 'SOC'}
            </span>
            <span>
              <span className={`font-semibold ${coreWarning ? 'text-[#f13a2c]' : 'text-[#03904a]'}`}>
                {isIce ? thermalState.coreTempC.toFixed(0) : (thermalState.batterySoc * 100).toFixed(1)}
              </span>
              <span className="text-[10px] text-[#969696]">{isIce ? '°C' : '%'}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Sub-strip: Turbo Boost / Brake Disc / EV Regen / Pitch / Load Split & Benchmarks */}
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#262626] pt-1 font-mono text-[10px] tabular-nums">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#969696]">
          {tb.enabled && (
            <span>
              BOOST <strong className="text-[#4c98b9]">{(tb.boostPressurePa / 1e5).toFixed(2)} bar</strong>{' '}
              <span className="text-[#666666]">({(tb.turboRpm / 1000).toFixed(0)}k)</span>
            </span>
          )}
          {!isIce && (
            <span>
              REGEN <strong className="text-[#4c98b9]">{(br.regenPowerW / 1000).toFixed(1)} kW</strong>
            </span>
          )}
          {evLimitText && <strong className="text-[#f13a2c]">{evLimitText}</strong>}
          <span>
            DISC <strong className={discColor}>{br.discTempC.toFixed(0)}°C</strong>
          </span>
          <span>
            PITCH <strong className="text-white">{pitchDeg >= 0 ? '+' : ''}{pitchDeg.toFixed(2)}°</strong>
          </span>
          <span>
            LOAD F/R <strong className="text-white">{frontPct}/{rearPct}%</strong>
          </span>
        </div>

        <div className="hidden flex-wrap items-center gap-x-3 gap-y-1 text-[#8f8f8f] md:flex">
          <span>
            0–100{' '}
            <strong className="text-[#03904a]">
              {benchmarks.zeroTo100Sec !== null ? `${benchmarks.zeroTo100Sec.toFixed(2)}s` : '—'}
            </strong>
          </span>
          <span>
            100–200{' '}
            <strong className="text-[#f6e500]">
              {benchmarks.hundredTo200Sec !== null ? `${benchmarks.hundredTo200Sec.toFixed(2)}s` : '—'}
            </strong>
          </span>
          {tb.enabled && (
            <span>
              PK BST <strong className="text-[#4c98b9]">{benchmarks.peakBoostBar.toFixed(2)} bar</strong>
            </span>
          )}
          <span>
            PK G <strong className="text-white">{peakG.toFixed(2)}g</strong>
          </span>
          <span>
            PK DISC <strong className={discColor}>{benchmarks.peakDiscTempC.toFixed(0)}°C</strong>
          </span>
        </div>
      </div>
    </header>
  );
}
