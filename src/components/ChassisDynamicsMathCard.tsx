import { useMemo } from 'react';
import katex from 'katex';
import { resolveVehicleParams } from '../physics/solver';
import type { SimInputs, SimState, VehiclePreset } from '../types/powertrain';

interface ChassisDynamicsMathCardProps {
  preset: VehiclePreset;
  inputs: SimInputs;
  simState: SimState;
}

function KaTeXLine({ tex }: { tex: string }) {
  const html = useMemo(
    () => katex.renderToString(tex, { throwOnError: false, displayMode: true }),
    [tex],
  );
  return <div className="max-w-full min-w-0 overflow-x-auto py-0.5" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function ChassisDynamicsMathCard({ preset, inputs, simState }: ChassisDynamicsMathCardProps) {
  const p = resolveVehicleParams(preset, inputs);
  const cd = simState.chassisDynamics;
  const br = simState.brakes;
  const deltaWN = (p.massKg * simState.accelerationMs2 * p.cgHeightM) / Math.max(0.5, p.wheelbaseM);
  const pitchDeg = (cd.pitchRad * 180) / Math.PI;
  const frontPct = (cd.frontLoadFraction * 100).toFixed(1);
  const rearPct = (cd.rearLoadFraction * 100).toFixed(1);

  return (
    <div className="space-y-1 border border-[#303030] border-l-2 border-l-[#f13a2c] bg-[#262626] p-3">
      <div className="text-[11px] font-semibold uppercase tracking-[1.1px] text-[#f13a2c]">
        5. Weight Transfer, Pitch &amp; Braking
      </div>
      <KaTeXLine
        tex={`\\Delta W_x = \\frac{m\\,a\\,h_{cg}}{L} = ${deltaWN.toFixed(0)}\\;\\text{N}`}
      />
      <KaTeXLine
        tex={`W_f / W_r = ${frontPct}\\% / ${rearPct}\\%,\\; \\theta_{\\text{pitch}} = ${pitchDeg >= 0 ? '+' : ''}${pitchDeg.toFixed(2)}^\\circ`}
      />
      <KaTeXLine
        tex={`F_{\\text{brk}} = F_{\\text{hyd}} + F_{\\text{reg}} = ${br.hydraulicBrakeForceN.toFixed(0)} + ${br.regenBrakeForceN.toFixed(0)}\\;\\text{N}`}
      />
      <KaTeXLine
        tex={`P_{\\text{reg}} = ${(br.regenPowerW / 1000).toFixed(1)}\\;\\text{kW},\\; P_{\\text{hyd}} = ${(br.hydraulicPowerW / 1000).toFixed(1)}\\;\\text{kW},\\; T_{\\text{disc}} = ${br.discTempC.toFixed(0)}^\\circ\\text{C}`}
      />
    </div>
  );
}
