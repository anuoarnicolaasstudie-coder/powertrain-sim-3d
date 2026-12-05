import { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { rpmToRadPerSec } from '../physics/solver';
import { sampleTorqueNm } from '../physics/torqueCurves';
import type { SimInputs, SimState, VehiclePreset } from '../types/powertrain';
import { TractiveForceChart } from './TractiveForceChart';

interface PerformanceChartProps {
  preset: VehiclePreset;
  inputs: SimInputs;
  simState: SimState;
}

interface CurveRow {
  rpm: number;
  torqueNm: number;
  powerKw: number;
}

export function PerformanceChart({ preset, inputs, simState }: PerformanceChartProps) {
  const [chartMode, setChartMode] = useState<'engine' | 'tractive'>('engine');

  const curveData = useMemo<CurveRow[]>(() => {
    const startRpm = preset.mode === 'EV' ? 0 : preset.idleRpm;
    const span = preset.redlineRpm - startRpm;
    const steps = 40;
    const rows: CurveRow[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const rpm = Math.round(startRpm + (span * i) / steps);
      const torqueNm = sampleTorqueNm(rpm, preset.torqueCurve, 1.0);
      const powerKw = (torqueNm * rpmToRadPerSec(rpm)) / 1000;
      rows.push({
        rpm,
        torqueNm: Number(torqueNm.toFixed(1)),
        powerKw: Number(powerKw.toFixed(2)),
      });
    }
    return rows;
  }, [preset]);

  const currentRpm = Math.min(preset.redlineRpm, Math.max(0, simState.engineRpm));
  const currentTorque = simState.engineTorqueNm;
  const currentPowerKw = simState.enginePowerW / 1000;

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-white/8 bg-[#111317] p-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            {preset.mode === 'EV' ? 'Motor Speed' : 'Engine Speed'}
          </div>
          <div className="font-mono text-sm font-semibold tabular-nums text-zinc-100">
            {simState.engineRpm.toFixed(0)} <span className="text-[11px] text-zinc-500">RPM</span>
          </div>
        </div>
        <div className="rounded-xl border border-white/8 bg-[#111317] p-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Torque Tₑ
          </div>
          <div className="font-mono text-sm font-semibold tabular-nums text-sky-300">
            {currentTorque.toFixed(1)} <span className="text-[11px] text-zinc-500">N·m</span>
          </div>
        </div>
        <div className="rounded-xl border border-white/8 bg-[#111317] p-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Power Pₑ
          </div>
          <div className="font-mono text-sm font-semibold tabular-nums text-amber-300">
            {currentPowerKw.toFixed(1)} <span className="text-[11px] text-zinc-500">kW</span>
          </div>
        </div>
        <div className="rounded-xl border border-white/8 bg-[#111317] p-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Road Speed
          </div>
          <div className="font-mono text-sm font-semibold tabular-nums text-emerald-300">
            {(simState.speedMs * 3.6).toFixed(1)}{' '}
            <span className="text-[11px] text-zinc-500">km/h</span>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-white/8 bg-[#111317] p-3">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            {chartMode === 'engine' ? 'Dyno Torque & Power' : 'Tractive Force vs. Road Load'}
          </span>
          <div className="inline-flex rounded-lg border border-white/10 bg-[#090a0c] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setChartMode('engine')}
              className={`rounded-md px-2 py-1 font-semibold transition ${
                chartMode === 'engine' ? 'bg-[#181b21] text-white' : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              Torque & Power
            </button>
            <button
              type="button"
              onClick={() => setChartMode('tractive')}
              className={`rounded-md px-2 py-1 font-semibold transition ${
                chartMode === 'tractive' ? 'bg-[#181b21] text-white' : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              Tractive vs Speed
            </button>
          </div>
        </div>

        {chartMode === 'tractive' ? (
          <TractiveForceChart preset={preset} inputs={inputs} simState={simState} />
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={curveData} margin={{ top: 10, right: 8, bottom: 10, left: 0 }}>
                <defs>
                  <linearGradient id="torqueGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="powerGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0} />
                  </linearGradient>
                </defs>

                <CartesianGrid stroke="#1f232c" strokeDasharray="3 3" />
                <XAxis
                  dataKey="rpm"
                  type="number"
                  domain={[preset.mode === 'EV' ? 0 : preset.idleRpm, preset.redlineRpm]}
                  padding={{ left: 10, right: 10 }}
                  tickMargin={6}
                  tick={{ fill: '#71717a', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                  stroke="#272b35"
                />
                <YAxis
                  yAxisId="torque"
                  tickMargin={6}
                  tick={{ fill: '#38bdf8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                  stroke="#38bdf8"
                  width={44}
                />
                <YAxis
                  yAxisId="power"
                  orientation="right"
                  tickMargin={6}
                  tick={{ fill: '#f59e0b', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                  stroke="#f59e0b"
                  width={42}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0e1015',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '0.625rem',
                    fontSize: '11px',
                    fontFamily: 'JetBrains Mono',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />

                <Area
                  yAxisId="torque"
                  type="monotone"
                  dataKey="torqueNm"
                  name="Max Torque (N·m)"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  fill="url(#torqueGrad)"
                  dot={false}
                  isAnimationActive={false}
                />
                <Area
                  yAxisId="power"
                  type="monotone"
                  dataKey="powerKw"
                  name="Max Power (kW)"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  fill="url(#powerGrad)"
                  dot={false}
                  isAnimationActive={false}
                />

                <ReferenceLine
                  x={currentRpm}
                  yAxisId="torque"
                  stroke="#34d399"
                  strokeDasharray="4 4"
                />
                <ReferenceDot
                  x={currentRpm}
                  y={currentTorque}
                  yAxisId="torque"
                  r={5}
                  fill="#38bdf8"
                  stroke="#ffffff"
                  strokeWidth={1.5}
                />
                <ReferenceDot
                  x={currentRpm}
                  y={currentPowerKw}
                  yAxisId="power"
                  r={5}
                  fill="#f59e0b"
                  stroke="#ffffff"
                  strokeWidth={1.5}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
