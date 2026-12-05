import { useMemo } from 'react';
import {
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { rpmToRadPerSec } from '../physics/solver';
import { sampleTorqueNm } from '../physics/torqueCurves';
import type { SimState, VehiclePreset } from '../types/powertrain';

interface PerformanceChartProps {
  preset: VehiclePreset;
  simState: SimState;
}

interface CurveRow {
  rpm: number;
  torqueNm: number;
  powerKw: number;
}

export function PerformanceChart({ preset, simState }: PerformanceChartProps) {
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
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
          <div className="text-[11px] text-slate-400">Engine Speed</div>
          <div className="font-mono text-sm font-semibold text-slate-100">
            {simState.engineRpm.toFixed(0)} RPM
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
          <div className="text-[11px] text-slate-400">Torque Tₑ</div>
          <div className="font-mono text-sm font-semibold text-sky-300">
            {currentTorque.toFixed(1)} N·m
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
          <div className="text-[11px] text-slate-400">Power Pₑ</div>
          <div className="font-mono text-sm font-semibold text-amber-300">
            {currentPowerKw.toFixed(1)} kW
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
          <div className="text-[11px] text-slate-400">Road Speed</div>
          <div className="font-mono text-sm font-semibold text-emerald-300">
            {(simState.speedMs * 3.6).toFixed(1)} km/h
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
        <div className="mb-2 text-xs font-semibold text-slate-300">
          Full-Throttle Torque & Power Envelope vs. Live Operating Point
        </div>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={curveData} margin={{ top: 10, right: 12, bottom: 8, left: 0 }}>
              <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
              <XAxis
                dataKey="rpm"
                type="number"
                domain={[preset.mode === 'EV' ? 0 : preset.idleRpm, preset.redlineRpm]}
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                stroke="#475569"
              />
              <YAxis
                yAxisId="torque"
                tick={{ fill: '#38bdf8', fontSize: 11 }}
                stroke="#38bdf8"
                width={42}
              />
              <YAxis
                yAxisId="power"
                orientation="right"
                tick={{ fill: '#fbbf24', fontSize: 11 }}
                stroke="#fbbf24"
                width={42}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: '0.5rem',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />

              <Line
                yAxisId="torque"
                type="monotone"
                dataKey="torqueNm"
                name="Max Torque (N·m)"
                stroke="#38bdf8"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                yAxisId="power"
                type="monotone"
                dataKey="powerKw"
                name="Max Power (kW)"
                stroke="#fbbf24"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />

              <ReferenceLine
                x={currentRpm}
                yAxisId="torque"
                stroke="#22c55e"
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
                fill="#fbbf24"
                stroke="#ffffff"
                strokeWidth={1.5}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
