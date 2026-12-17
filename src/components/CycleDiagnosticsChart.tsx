import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeEvDriveTelemetry } from '../physics/evDrive';
import { computeIceCycleTelemetry, sampleIceCycleTraces } from '../physics/iceCycle';
import type { SimInputs, SimState, ThermalState, VehiclePreset } from '../types/powertrain';

interface CycleDiagnosticsChartProps {
  preset: VehiclePreset;
  inputs: SimInputs;
  simState: SimState;
  thermalState: ThermalState;
}

const TOOLTIP_STYLE = {
  backgroundColor: '#181818',
  border: '1px solid #303030',
  borderRadius: '0px',
  fontSize: '11px',
  fontFamily: 'JetBrains Mono',
};

function StatCell({ label, value, color = 'text-white' }: { label: React.ReactNode; value: string; color?: string }) {
  return (
    <div className="border border-[#303030] bg-[#202020] px-2.5 py-1.5">
      <div className="text-[10px] font-semibold uppercase tracking-[0.8px] text-[#8f8f8f]">{label}</div>
      <div className={`font-mono text-xs font-semibold tabular-nums ${color}`}>{value}</div>
    </div>
  );
}

export function CycleDiagnosticsChart({
  preset, inputs, simState, thermalState,
}: CycleDiagnosticsChartProps) {
  const [iceView, setIceView] = useState<'pv' | 'torque'>('pv');

  const iceTelem = useMemo(
    () => (preset.mode === 'ICE'
      ? computeIceCycleTelemetry(
          preset,
          simState.engineRpm,
          simState.engineTorqueNm,
          inputs.throttle,
          simState.turbo.boostPressurePa,
        )
      : null),
    [preset, simState.engineRpm, simState.engineTorqueNm, inputs.throttle, simState.turbo.boostPressurePa],
  );

  const iceTraces = useMemo(
    () => (preset.mode === 'ICE'
      ? sampleIceCycleTraces(
          preset,
          simState.engineRpm,
          simState.engineTorqueNm,
          inputs.throttle,
          72,
          simState.turbo.boostPressurePa,
        )
      : []),
    [preset, simState.engineRpm, simState.engineTorqueNm, inputs.throttle, simState.turbo.boostPressurePa],
  );

  const evTelem = useMemo(
    () => (preset.mode === 'EV'
      ? computeEvDriveTelemetry(preset, simState.engineRpm, simState.engineTorqueNm, thermalState.batterySoc)
      : null),
    [preset, simState.engineRpm, simState.engineTorqueNm, thermalState.batterySoc],
  );

  const pitchDeg = (simState.chassisDynamics.pitchRad * 180) / Math.PI;
  const frontPct = Math.round(simState.chassisDynamics.frontLoadFraction * 100);
  const rearPct = Math.round(simState.chassisDynamics.rearLoadFraction * 100);
  const discColor =
    simState.brakes.discTempC >= 250
      ? 'text-[#f13a2c]'
      : simState.brakes.discTempC >= 120
        ? 'text-[#f6e500]'
        : 'text-white';

  if (preset.mode === 'ICE' && iceTelem) {
    const bsfcGkwh = iceTelem.bsfcKgPerJ > 0 ? (iceTelem.bsfcKgPerJ * 3.6e9).toFixed(0) : '—';
    const tb = simState.turbo;
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-1.5">
          <StatCell label="BMEP (bar)" value={`${(iceTelem.bmepPa / 1e5).toFixed(2)} bar`} color="text-[#4c98b9]" />
          <StatCell label="Peak P_cyl" value={`${(iceTelem.peakCylinderPressurePa / 1e5).toFixed(1)} bar`} color="text-[#da291c]" />
          <StatCell label="Mean Piston Spd" value={`${iceTelem.meanPistonSpeedMs.toFixed(1)} m/s`} />
          <StatCell label="2nd Shake F₂" value={`${(iceTelem.secondaryShakePeakN / 1000).toFixed(2)} kN`} color="text-[#f6e500]" />
          <StatCell
            label={<>BSFC / <span className="normal-case">η<sub>th</sub></span></>}
            value={`${bsfcGkwh} g/kWh (${(iceTelem.thermalEfficiency * 100).toFixed(1)}%)`}
          />
          <StatCell label="Coolant / Oil" value={`${thermalState.coreTempC.toFixed(1)}° / ${thermalState.auxTempC.toFixed(1)}°C`} />
          <StatCell
            label="Turbo Boost / RPM"
            value={tb.enabled ? `${(tb.boostPressurePa / 1e5).toFixed(2)} bar · ${(tb.turboRpm / 1000).toFixed(0)}k` : 'NA · 0.00 bar'}
            color={tb.enabled ? 'text-[#4c98b9]' : 'text-[#8f8f8f]'}
          />
          <StatCell label="Brake Disc Temp" value={`${simState.brakes.discTempC.toFixed(0)} °C`} color={discColor} />
          <StatCell
            label="Pitch / Load F:R"
            value={`${pitchDeg >= 0 ? '+' : ''}${pitchDeg.toFixed(2)}° · ${frontPct}/${rearPct}%`}
          />
          <StatCell
            label="Brake Hyd Power"
            value={`${(simState.brakes.hydraulicPowerW / 1000).toFixed(1)} kW`}
            color={simState.brakes.hydraulicPowerW > 1000 ? 'text-[#f13a2c]' : 'text-white'}
          />
        </div>

        <div className="flex justify-end select-none">
          <div role="group" aria-label="ICE cycle trace view" className="inline-flex border border-[#303030] bg-[#181818] text-[10px]">
            <button
              type="button"
              aria-pressed={iceView === 'pv'}
              onClick={() => setIceView('pv')}
              className={`border-r border-[#303030] px-2.5 py-1 font-semibold uppercase tracking-[0.8px] ${
                iceView === 'pv' ? 'bg-[#da291c] text-white' : 'text-[#969696] hover:text-white'
              }`}
            >
              P–V (bar)
            </button>
            <button
              type="button"
              aria-pressed={iceView === 'torque'}
              onClick={() => setIceView('torque')}
              className={`px-2.5 py-1 font-semibold uppercase tracking-[0.8px] ${
                iceView === 'torque' ? 'bg-[#da291c] text-white' : 'text-[#969696] hover:text-white'
              }`}
            >
              720° Torque Ripple
            </button>
          </div>
        </div>

        <div className="h-56 w-full select-none">
          <ResponsiveContainer width="100%" height="100%">
            {iceView === 'pv' ? (
              <LineChart data={iceTraces} margin={{ top: 10, right: 16, bottom: 8, left: 6 }}>
                <CartesianGrid stroke="#303030" strokeDasharray="3 3" />
                <XAxis dataKey="volumeCm3" type="number" domain={['auto', 'auto']} tick={{ fill: '#8f8f8f', fontSize: 10, fontFamily: 'JetBrains Mono' }} stroke="#303030" unit=" cc" />
                <YAxis tick={{ fill: '#da291c', fontSize: 10, fontFamily: 'JetBrains Mono' }} stroke="#da291c" width={48} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Line type="linear" dataKey="pressureBar" name="Cylinder P (bar)" stroke="#da291c" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            ) : (
              <LineChart data={iceTraces} margin={{ top: 10, right: 12, bottom: 8, left: 6 }}>
                <CartesianGrid stroke="#303030" strokeDasharray="3 3" />
                <XAxis dataKey="crankDeg" type="number" domain={[0, 720]} tick={{ fill: '#8f8f8f', fontSize: 10, fontFamily: 'JetBrains Mono' }} stroke="#303030" unit="°" />
                <YAxis tick={{ fill: '#8f8f8f', fontSize: 10, fontFamily: 'JetBrains Mono' }} stroke="#303030" width={48} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '10px' }} />
                <Line type="monotone" dataKey="totalGasTorqueNm" name="Gas T (N·m)" stroke="#4c98b9" strokeWidth={1.8} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="totalInertialTorqueNm" name="Inertial T (N·m)" stroke="#f6e500" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="totalNetTorqueNm" name="Net 4-Cyl (N·m)" stroke="#03904a" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>
    );
  }

  const totalLossW = evTelem ? evTelem.copperLossW + evTelem.coreLossW + evTelem.inverterLossW : 0;
  const lossBars = evTelem
    ? [
        { name: 'Copper', kw: Number((evTelem.copperLossW / 1000).toFixed(2)), fill: '#ff5e00' },
        { name: 'Core Fe', kw: Number((evTelem.coreLossW / 1000).toFixed(2)), fill: '#f6e500' },
        { name: 'SiC Inv', kw: Number((evTelem.inverterLossW / 1000).toFixed(2)), fill: '#da291c' },
        { name: 'Total Loss', kw: Number((totalLossW / 1000).toFixed(2)), fill: '#4c98b9' },
      ]
    : [];

  return (
    <div className="space-y-3">
      {evTelem && (
        <>
          <div className="grid grid-cols-2 gap-1.5">
            <StatCell label="Mech Output kW" value={`${(simState.enginePowerW / 1000).toFixed(1)} kW`} color="text-[#4c98b9]" />
            <StatCell label={<>Drive Efficiency <span className="normal-case">η</span></>} value={`${(evTelem.driveEfficiency * 100).toFixed(1)} %`} color="text-[#03904a]" />
            <StatCell label="dq Currents" value={`${evTelem.idCurrentA.toFixed(0)} / ${evTelem.iqCurrentA.toFixed(0)} A`} color="text-[#4c98b9]" />
            <StatCell label="DC Bus V / I" value={`${evTelem.terminalVoltageV.toFixed(0)}V / ${evTelem.dcCurrentA.toFixed(0)}A`} />
            <StatCell label="Battery SOC" value={`${(thermalState.batterySoc * 100).toFixed(2)} %`} color="text-[#03904a]" />
            <StatCell label="Stator / SiC" value={`${thermalState.coreTempC.toFixed(1)}° / ${thermalState.auxTempC.toFixed(1)}°C`} />
            <StatCell label="EV Regen / Disc" value={`${(simState.brakes.regenPowerW / 1000).toFixed(1)} kW · ${simState.brakes.discTempC.toFixed(0)}°C`} color={simState.brakes.regenPowerW > 100 ? 'text-[#4c98b9]' : discColor} />
            <StatCell label="Pitch / Load F:R" value={`${pitchDeg >= 0 ? '+' : ''}${pitchDeg.toFixed(2)}° · ${frontPct}/${rearPct}%`} />
          </div>

          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.8px] text-[#8f8f8f]">
            <span>Electrical Losses Only</span>
            <span className="font-mono normal-case text-[#969696]">kW scale</span>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={lossBars} margin={{ top: 8, right: 12, bottom: 4, left: 4 }}>
                <CartesianGrid stroke="#303030" strokeDasharray="3 3" />
                <XAxis dataKey="name" interval={0} tick={{ fill: '#8f8f8f', fontSize: 10, fontFamily: 'JetBrains Mono' }} stroke="#303030" />
                <YAxis tick={{ fill: '#8f8f8f', fontSize: 10, fontFamily: 'JetBrains Mono' }} stroke="#303030" width={48} unit=" kW" />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="kw" name="Loss (kW)" isAnimationActive={false}>
                  {lossBars.map((entry, idx) => (
                    <Cell key={`bar-${idx}`} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  );
}
