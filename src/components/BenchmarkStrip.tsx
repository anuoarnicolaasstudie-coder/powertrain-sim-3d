import type { PerformanceBenchmarks } from '../hooks/useBenchmarks';

interface BenchmarkStripProps {
  benchmarks: PerformanceBenchmarks;
  turboEnabled: boolean;
}

export function BenchmarkStrip({ benchmarks, turboEnabled }: BenchmarkStripProps) {
  const discColor =
    benchmarks.peakDiscTempC >= 250
      ? 'text-[#f13a2c]'
      : benchmarks.peakDiscTempC >= 120
        ? 'text-[#f6e500]'
        : 'text-white';

  const peakGDisplay =
    benchmarks.peakBrakeG > 0.05 || benchmarks.peakAccelG > 0.05
      ? `+${benchmarks.peakAccelG.toFixed(2)} / -${benchmarks.peakBrakeG.toFixed(2)} g`
      : '0.00 g';

  return (
    <div className="space-y-1.5 border border-[#303030] bg-[#202020] p-2.5">
      <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[1px] text-[#8f8f8f]">
        <span>Performance Benchmarks</span>
        <span className="font-mono normal-case text-[#666666]">WOT &amp; Brake Telemetry</span>
      </div>
      <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px] tabular-nums">
        <div className="border border-[#303030] bg-[#181818] px-2 py-1.5">
          <div className="text-[9px] uppercase tracking-[0.8px] text-[#8f8f8f]">0–100 km/h</div>
          <div className="font-semibold text-[#03904a]">
            {benchmarks.zeroTo100Sec !== null ? `${benchmarks.zeroTo100Sec.toFixed(2)} s` : '—'}
          </div>
        </div>
        <div className="border border-[#303030] bg-[#181818] px-2 py-1.5">
          <div className="text-[9px] uppercase tracking-[0.8px] text-[#8f8f8f]">100–200 km/h</div>
          <div className="font-semibold text-[#f6e500]">
            {benchmarks.hundredTo200Sec !== null ? `${benchmarks.hundredTo200Sec.toFixed(2)} s` : '—'}
          </div>
        </div>
        <div className="border border-[#303030] bg-[#181818] px-2 py-1.5">
          <div className="text-[9px] uppercase tracking-[0.8px] text-[#8f8f8f]">Peak Boost</div>
          <div className="font-semibold text-[#4c98b9]">
            {turboEnabled ? `${benchmarks.peakBoostBar.toFixed(2)} bar` : 'NA / EV'}
          </div>
        </div>
        <div className="col-span-2 border border-[#303030] bg-[#181818] px-2 py-1.5">
          <div className="text-[9px] uppercase tracking-[0.8px] text-[#8f8f8f]">Peak Accel / Brake G</div>
          <div className="font-semibold text-white">{peakGDisplay}</div>
        </div>
        <div className="border border-[#303030] bg-[#181818] px-2 py-1.5">
          <div className="text-[9px] uppercase tracking-[0.8px] text-[#8f8f8f]">Peak Disc</div>
          <div className={`font-semibold ${discColor}`}>{benchmarks.peakDiscTempC.toFixed(0)} °C</div>
        </div>
      </div>
    </div>
  );
}
