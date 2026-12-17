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
import type { SimInputs, SimState, ThermalState, VehiclePreset } from '../types/powertrain';
import { CycleDiagnosticsChart } from './CycleDiagnosticsChart';
import { TractiveForceChart } from './TractiveForceChart';

interface PerformanceChartProps {
  preset: VehiclePreset;
  inputs: SimInputs;
  simState: SimState;
  thermalState: ThermalState;
}

interface CurveRow {
  rpm: number;
  torqueNm: number;
  powerKw: number;
}

export function PerformanceChart({ preset, inputs, simState, thermalState }: PerformanceChartProps) {
  const [chartMode, setChartMode] = useState<'engine' | 'tractive' | 'cycle'>('engine');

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
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <div className="border border-[#303030] bg-[#202020] p-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-[1.1px] text-[#8f8f8f]">
            {preset.mode === 'EV' ? 'Motor Speed' : 'Engine Speed'}
          </div>
          <div className="font-mono text-sm font-semibold tabular-nums text-white">
            {simState.engineRpm.toFixed(0)} <span className="text-[11px] text-[#8f8f8f]">RPM</span>
          </div>
        </div>
        <div className="border border-[#303030] bg-[#202020] p-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-[1.1px] text-[#8f8f8f]">
            Torque Tₑ
          </div>
          <div className="font-mono text-sm font-semibold tabular-nums text-[#4c98b9]">
            {currentTorque.toFixed(1)} <span className="text-[11px] text-[#8f8f8f]">N·m</span>
          </div>
        </div>
        <div className="border border-[#303030] bg-[#202020] p-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-[1.1px] text-[#8f8f8f]">
            Power Pₑ
          </div>
          <div className="font-mono text-sm font-semibold tabular-nums text-[#f6e500]">
            {currentPowerKw.toFixed(1)} <span className="text-[11px] text-[#8f8f8f]">kW</span>
          </div>
        </div>
        <div className="border border-[#303030] bg-[#202020] p-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-[1.1px] text-[#8f8f8f]">
            Road Speed
          </div>
          <div className="font-mono text-sm font-semibold tabular-nums text-white">
            {(simState.speedMs * 3.6).toFixed(1)}{' '}
            <span className="text-[11px] text-[#8f8f8f]">km/h</span>
          </div>
        </div>
      </div>

      <div className="border border-[#303030] bg-[#262626] p-3">
        <div className="mb-3 flex flex-col gap-2.5 border-b border-[#303030] pb-3">
          <span className="text-[11px] font-semibold uppercase tracking-[1.1px] text-[#969696]">
            {chartMode === 'engine'
              ? 'Dyno Torque & Power'
              : chartMode === 'tractive'
                ? 'Tractive Force vs. Road Load'
                : preset.mode === 'ICE'
                  ? '4-Stroke Cycle & Shaking'
                  : 'IPMSM dq-Axis & Losses'}
          </span>
          <div role="group" aria-label="Chart mode" className="grid w-full grid-cols-3 border border-[#303030] bg-[#181818] text-[10px] select-none">
            <button
              type="button"
              aria-pressed={chartMode === 'engine'}
              onClick={() => setChartMode('engine')}
              className={`border-r border-[#303030] px-2 py-1.5 text-center font-semibold uppercase tracking-[0.8px] transition ${
                chartMode === 'engine' ? 'bg-[#da291c] text-white' : 'text-[#969696] hover:text-white'
              }`}
            >
              Dyno
            </button>
            <button
              type="button"
              aria-pressed={chartMode === 'tractive'}
              onClick={() => setChartMode('tractive')}
              className={`border-r border-[#303030] px-2 py-1.5 text-center font-semibold uppercase tracking-[0.8px] transition ${
                chartMode === 'tractive' ? 'bg-[#da291c] text-white' : 'text-[#969696] hover:text-white'
              }`}
            >
              Tractive
            </button>
            <button
              type="button"
              aria-pressed={chartMode === 'cycle'}
              onClick={() => setChartMode('cycle')}
              className={`px-2 py-1.5 text-center font-semibold uppercase tracking-[0.8px] transition ${
                chartMode === 'cycle' ? 'bg-[#da291c] text-white' : 'text-[#969696] hover:text-white'
              }`}
            >
              Cycle / Drive
            </button>
          </div>
        </div>

        {chartMode === 'tractive' ? (
          <TractiveForceChart preset={preset} inputs={inputs} simState={simState} />
        ) : chartMode === 'cycle' ? (
          <CycleDiagnosticsChart preset={preset} inputs={inputs} simState={simState} thermalState={thermalState} />
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={curveData} margin={{ top: 10, right: 8, bottom: 10, left: 0 }}>
                <defs>
                  <linearGradient id="torqueGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4c98b9" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#4c98b9" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="powerGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f6e500" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#f6e500" stopOpacity={0.0} />
                  </linearGradient>
                </defs>

                <CartesianGrid stroke="#303030" strokeDasharray="3 3" />
                <XAxis
                  dataKey="rpm"
                  type="number"
                  domain={[preset.mode === 'EV' ? 0 : preset.idleRpm, preset.redlineRpm]}
                  padding={{ left: 10, right: 10 }}
                  tickMargin={6}
                  tick={{ fill: '#8f8f8f', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                  stroke="#303030"
                />
                <YAxis
                  yAxisId="torque"
                  tickMargin={6}
                  tick={{ fill: '#4c98b9', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                  stroke="#4c98b9"
                  width={44}
                />
                <YAxis
                  yAxisId="power"
                  orientation="right"
                  tickMargin={6}
                  tick={{ fill: '#f6e500', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                  stroke="#f6e500"
                  width={42}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#181818',
                    border: '1px solid #303030',
                    borderRadius: '0px',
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
                  stroke="#4c98b9"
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
                  stroke="#f6e500"
                  strokeWidth={2}
                  fill="url(#powerGrad)"
                  dot={false}
                  isAnimationActive={false}
                />

                <ReferenceLine x={currentRpm} yAxisId="torque" stroke="#ffffff" strokeDasharray="4 4" />
                <ReferenceDot
                  x={currentRpm}
                  y={Math.max(0, currentTorque)}
                  yAxisId="torque"
                  r={5}
                  fill="#4c98b9"
                  stroke="#ffffff"
                  strokeWidth={1.5}
                />
                <ReferenceDot
                  x={currentRpm}
                  y={Math.max(0, currentPowerKw)}
                  yAxisId="power"
                  r={5}
                  fill="#f6e500"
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
