import { useMemo } from 'react';
import katex from 'katex';
import { computeEvDriveTelemetry } from '../physics/evDrive';
import { computeIceCycleTelemetry, resolveIceGeometry } from '../physics/iceCycle';
import type { SimInputs, SimState, ThermalState, VehiclePreset } from '../types/powertrain';

interface ThermodynamicsMathCardProps {
  preset: VehiclePreset;
  inputs: SimInputs;
  simState: SimState;
  thermalState: ThermalState;
}

function KaTeXLine({ tex }: { tex: string }) {
  const html = useMemo(
    () => katex.renderToString(tex, { throwOnError: false, displayMode: true }),
    [tex],
  );
  return <div className="max-w-full min-w-0 overflow-x-auto py-0.5" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function ThermodynamicsMathCard({
  preset, inputs, simState, thermalState,
}: ThermodynamicsMathCardProps) {
  if (preset.mode === 'ICE') {
    const g = resolveIceGeometry(preset);
    const t = computeIceCycleTelemetry(
      preset,
      simState.engineRpm,
      simState.engineTorqueNm,
      inputs.throttle,
      simState.turbo.boostPressurePa,
    );
    const dispL = t.displacementM3 * 1000;
    const bmepBar = t.bmepPa / 1e5;
    const tb = simState.turbo;

    return (
      <div className="space-y-1 border border-[#303030] border-l-2 border-l-[#f6e500] bg-[#262626] p-3">
        <div className="text-[11px] font-semibold uppercase tracking-[1.1px] text-[#f6e500]">
          4. Cycle Thermodynamics, Boost &amp; Thermal
        </div>
        <KaTeXLine
          tex={`V_d = ${dispL.toFixed(3)}\\;\\text{L}\\;(${g.cylinders}\\times${(g.boreM * 1000).toFixed(0)}\\!\\times\\!${(g.strokeM * 1000).toFixed(0)}\\,\\text{mm})`}
        />
        <KaTeXLine
          tex={`\\text{BMEP} = \\frac{4\\pi T_e}{V_d} = ${bmepBar.toFixed(2)}\\;\\text{bar}`}
        />
        {tb.enabled && (
          <>
            <KaTeXLine
              tex={`p_{\\text{boost}} = ${(tb.boostPressurePa / 1e5).toFixed(2)}\\;\\text{bar},\\; N_t = ${(tb.turboRpm / 1000).toFixed(1)}\\;\\text{kRPM}`}
            />
            <KaTeXLine
              tex={`\\text{WG} = ${(tb.wastegateDuty * 100).toFixed(0)}\\%,\\; T_{\\text{chg}} = ${tb.chargeAirTempC.toFixed(1)}^\\circ\\text{C}`}
            />
          </>
        )}
        <KaTeXLine
          tex={`\\bar{v}_p = ${t.meanPistonSpeedMs.toFixed(2)}\\;\\text{m/s},\\; \\dot{Q}_{\\text{rej}} = ${(t.heatRejectionW / 1000).toFixed(1)}\\;\\text{kW}`}
        />
        <KaTeXLine
          tex={`T_{\\text{cool}} = ${thermalState.coreTempC.toFixed(1)}^\\circ\\text{C},\\; T_{\\text{oil}} = ${thermalState.auxTempC.toFixed(1)}^\\circ\\text{C}`}
        />
      </div>
    );
  }

  const ev = computeEvDriveTelemetry(preset, simState.engineRpm, simState.engineTorqueNm, thermalState.batterySoc);
  return (
    <div className="space-y-1 border border-[#303030] border-l-2 border-l-[#f6e500] bg-[#262626] p-3">
      <div className="text-[11px] font-semibold uppercase tracking-[1.1px] text-[#f6e500]">
        4. IPMSM dq-Axis, DC Bus &amp; Thermal
      </div>
      <KaTeXLine
        tex={`i_d = ${ev.idCurrentA.toFixed(1)}\\;\\text{A},\\quad i_q = ${ev.iqCurrentA.toFixed(1)}\\;\\text{A}`}
      />
      <KaTeXLine
        tex={`V_{\\text{term}} = ${ev.terminalVoltageV.toFixed(1)}\\;\\text{V},\\quad I_{\\text{dc}} = ${ev.dcCurrentA.toFixed(1)}\\;\\text{A}`}
      />
      <KaTeXLine
        tex={`\\eta_{\\text{drive}} = ${(ev.driveEfficiency * 100).toFixed(1)}\\%,\\quad P_{\\text{loss}} = ${(ev.heatRejectionW / 1000).toFixed(2)}\\;\\text{kW}`}
      />
      <KaTeXLine
        tex={`\\text{SOC} = ${(thermalState.batterySoc * 100).toFixed(2)}\\%,\\; T_{\\text{stator}} = ${thermalState.coreTempC.toFixed(1)}^\\circ\\text{C}`}
      />
    </div>
  );
}
