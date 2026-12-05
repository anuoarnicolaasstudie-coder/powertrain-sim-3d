import { useMemo } from 'react';
import {
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AIR_DENSITY_KGM3, GRAVITY_MS2, radPerSecToRpm } from '../physics/solver';
import { sampleTorqueNm } from '../physics/torqueCurves';
import type { SimInputs, SimState, VehiclePreset } from '../types/powertrain';

interface TractiveForceChartProps {
  preset: VehiclePreset;
  inputs: SimInputs;
  simState: SimState;
}

const GEAR_COLORS = ['#38bdf8', '#22d3ee', '#34d399', '#a3e635', '#fbbf24', '#fb923c'];

export function TractiveForceChart({ preset, inputs, simState }: TractiveForceChartProps) {
  const { rows, maxSpeedKmh } = useMemo(() => {
    const massKg = inputs.overrides?.massKg ?? preset.massKg;
    const finalDrive = inputs.overrides?.finalDriveRatio ?? preset.finalDriveRatio;
    const dragCoeff = inputs.overrides?.dragCoeff ?? preset.dragCoeff;
    const frontalArea = inputs.overrides?.frontalAreaM2 ?? preset.frontalAreaM2;
    const gradeRad = inputs.roadGradeRad;

    const minRatio = Math.min(...preset.gearRatios) * finalDrive;
    const redlineOmegaE = (2 * Math.PI * preset.redlineRpm) / 60;
    const topVms = Math.min(95, (redlineOmegaE / Math.max(0.5, minRatio)) * preset.wheelRadiusM);
    const maxKmh = Math.max(60, Math.ceil((topVms * 3.6) / 20) * 20);

    const steps = 45;
    const data: Array<Record<string, number | null>> = [];

    for (let i = 0; i <= steps; i += 1) {
      const speedKmh = Math.round((maxKmh * i) / steps);
      const v = speedKmh / 3.6;
      const fRoll = preset.rollingResistanceCoeff * massKg * GRAVITY_MS2 * Math.cos(gradeRad);
      const fDrag = 0.5 * AIR_DENSITY_KGM3 * dragCoeff * frontalArea * v * v;
      const fGrade = massKg * GRAVITY_MS2 * Math.sin(gradeRad);
      const row: Record<string, number | null> = {
        speedKmh,
        roadLoadN: Math.round(fRoll + fDrag + fGrade),
      };

      preset.gearRatios.forEach((ratio, gIdx) => {
        const iTot = ratio * finalDrive;
        const omegaE = (v / preset.wheelRadiusM) * iTot;
        const rpm = radPerSecToRpm(omegaE);
        if (rpm > preset.redlineRpm) {
          row[`g${gIdx + 1}`] = null;
        } else {
          const effRpm = preset.mode === 'ICE' ? Math.max(preset.idleRpm, rpm) : rpm;
          const tE = sampleTorqueNm(effRpm, preset.torqueCurve, 1.0);
          const fT = (tE * iTot * preset.drivelineEfficiency) / preset.wheelRadiusM;
          row[`g${gIdx + 1}`] = Math.round(fT);
        }
      });

      data.push(row);
    }

    return { rows: data, maxSpeedKmh: maxKmh };
  }, [preset, inputs]);

  const currentSpeedKmh = Math.min(maxSpeedKmh, simState.speedMs * 3.6);
  const currentTractiveN = Math.round(simState.forces.tractiveForceN);

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 10, right: 12, bottom: 10, left: 4 }}>
          <CartesianGrid stroke="#1f232c" strokeDasharray="3 3" />
          <XAxis
            dataKey="speedKmh"
            type="number"
            domain={[0, maxSpeedKmh]}
            padding={{ left: 8, right: 8 }}
            tickMargin={6}
            tick={{ fill: '#71717a', fontSize: 10, fontFamily: 'JetBrains Mono' }}
            stroke="#272b35"
            unit=" km/h"
          />
          <YAxis
            tickMargin={6}
            tick={{ fill: '#94a3b8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
            stroke="#272b35"
            width={48}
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
          <Legend wrapperStyle={{ fontSize: '10px', paddingTop: '6px' }} />

          {preset.gearRatios.map((_, idx) => (
            <Line
              key={`g-line-${idx}`}
              type="monotone"
              dataKey={`g${idx + 1}`}
              name={preset.gearRatios.length === 1 ? 'Fₜ (1-Spd)' : `G${idx + 1} Fₜ`}
              stroke={GEAR_COLORS[idx % GEAR_COLORS.length]}
              strokeWidth={simState.gearIndex === idx ? 2.5 : 1.4}
              strokeOpacity={simState.gearIndex === idx ? 1 : 0.55}
              dot={false}
              connectNulls={false}
              isAnimationActive={false}
            />
          ))}

          <Line
            type="monotone"
            dataKey="roadLoadN"
            name="Road Load (Fᵣₑₛ)"
            stroke="#ef4444"
            strokeWidth={2}
            strokeDasharray="5 3"
            dot={false}
            isAnimationActive={false}
          />

          <ReferenceDot
            x={currentSpeedKmh}
            y={currentTractiveN}
            r={5}
            fill="#34d399"
            stroke="#ffffff"
            strokeWidth={1.5}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
