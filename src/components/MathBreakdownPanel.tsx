import { useMemo } from 'react';
import katex from 'katex';
import { AIR_DENSITY_KGM3, GRAVITY_MS2 } from '../physics/solver';
import type { SimInputs, SimState, VehiclePreset } from '../types/powertrain';

interface MathBreakdownPanelProps {
  preset: VehiclePreset;
  inputs: SimInputs;
  simState: SimState;
}

function KaTeXBlock({ tex, displayMode = true }: { tex: string; displayMode?: boolean }) {
  const html = useMemo(
    () => katex.renderToString(tex, { throwOnError: false, displayMode }),
    [tex, displayMode],
  );
  return <div className="overflow-x-auto py-0.5" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function MathBreakdownPanel({ preset, inputs, simState }: MathBreakdownPanelProps) {
  const massKg = inputs.overrides?.massKg ?? preset.massKg;
  const dragCoeff = inputs.overrides?.dragCoeff ?? preset.dragCoeff;
  const frontalAreaM2 = inputs.overrides?.frontalAreaM2 ?? preset.frontalAreaM2;
  const gradeRad = inputs.roadGradeRad;
  const f = simState.forces;

  const symbols = [
    ['N', `${simState.engineRpm.toFixed(0)}`, 'RPM'],
    ['ωₑ', `${simState.engineOmegaRadS.toFixed(2)}`, 'rad/s'],
    ['Tₑ', `${simState.engineTorqueNm.toFixed(1)}`, 'N·m'],
    ['Pₑ', `${simState.enginePowerW.toFixed(0)}`, 'W'],
    ['i_g', `${simState.gearRatio.toFixed(2)}`, '—'],
    ['i_f', `${simState.finalDriveRatio.toFixed(2)}`, '—'],
    ['i_tot', `${simState.totalRatio.toFixed(2)}`, '—'],
    ['ω_w', `${simState.wheelOmegaRadS.toFixed(2)}`, 'rad/s'],
    ['T_w', `${simState.wheelTorqueNm.toFixed(1)}`, 'N·m'],
    ['v', `${simState.speedMs.toFixed(2)}`, 'm/s'],
    ['α', `${gradeRad.toFixed(3)}`, 'rad'],
    ['a', `${simState.accelerationMs2.toFixed(2)}`, 'm/s²'],
  ];

  const isStaticEquilibrium =
    simState.speedMs === 0 && Math.abs(simState.accelerationMs2) < 1e-6;

  return (
    <div className="space-y-3 text-xs">
      {(simState.clutchSlipping || simState.revLimited || isStaticEquilibrium) && (
        <div className="flex flex-wrap gap-2">
          {isStaticEquilibrium && (
            <span className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-300">
              Static Equilibrium (v = 0, a = 0 m/s²)
            </span>
          )}
          {simState.clutchSlipping && (
            <span className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-amber-300">
              Launch Clutch Slipping (N = {preset.idleRpm} RPM)
            </span>
          )}
          {simState.revLimited && (
            <span className="rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-red-300">
              Redline Rev-Limiter Active (Tₑ = 0 N·m)
            </span>
          )}
        </div>
      )}

      {/* Live SI Symbol Table */}
      <div className="rounded-xl border border-white/8 bg-[#111317] p-3">
        <div className="mb-2.5 flex items-center justify-between text-[10px] font-semibold text-zinc-400">
          <span className="uppercase tracking-wider">Live SI State Vector</span>
          <span className="font-mono normal-case text-zinc-500">
            g={GRAVITY_MS2} · ρ={AIR_DENSITY_KGM3}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          {symbols.map(([sym, val, unit]) => (
            <div key={sym} className="rounded-lg border border-white/6 bg-[#181b21] px-2 py-1.5">
              <div className="font-mono text-[10px] text-zinc-400">{sym}</div>
              <div className="whitespace-nowrap font-mono text-[11px] font-semibold tabular-nums text-zinc-100">
                {val} <span className="text-[9px] font-normal text-zinc-500">{unit}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Stage 1: Power Unit */}
      <div className="space-y-1 rounded-xl border border-white/8 border-l-2 border-l-sky-400 bg-[#111317] p-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
          1. Power Unit Angular Speed & Power
        </div>
        <KaTeXBlock
          tex={`\\omega_e = \\frac{2\\pi N}{60} = \\frac{2\\pi (${simState.engineRpm.toFixed(0)})}{60} = ${simState.engineOmegaRadS.toFixed(2)}\\;\\text{rad/s}`}
        />
        <KaTeXBlock
          tex={`P_e = T_e\\,\\omega_e = (${simState.engineTorqueNm.toFixed(1)})(${simState.engineOmegaRadS.toFixed(2)}) = ${simState.enginePowerW.toFixed(0)}\\;\\text{W}`}
        />
      </div>

      {/* Stage 2: Driveline & Tractive Force */}
      <div className="space-y-1 rounded-xl border border-white/8 border-l-2 border-l-emerald-400 bg-[#111317] p-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
          2. Driveline Multiplication & Tractive Force
        </div>
        <KaTeXBlock
          tex={`i_{\\text{tot}} = i_g\\,i_f = (${simState.gearRatio.toFixed(2)})(${simState.finalDriveRatio.toFixed(2)}) = ${simState.totalRatio.toFixed(2)},\\quad \\omega_w = \\frac{v}{r_w} = ${simState.wheelOmegaRadS.toFixed(2)}\\;\\text{rad/s}`}
        />
        <KaTeXBlock
          tex={`T_w = T_e\\,i_{\\text{tot}}\\,\\eta_t = (${simState.engineTorqueNm.toFixed(1)})(${simState.totalRatio.toFixed(2)})(${preset.drivelineEfficiency.toFixed(2)}) = ${simState.wheelTorqueNm.toFixed(1)}\\;\\text{N}\\!\\cdot\\!\\text{m}`}
        />
        <KaTeXBlock
          tex={`F_t = \\frac{T_w}{r_w} = \\frac{${simState.wheelTorqueNm.toFixed(1)}}{${preset.wheelRadiusM.toFixed(3)}} = ${f.tractiveForceN.toFixed(1)}\\;\\text{N}`}
        />
      </div>

      {/* Stage 3: Resistive Forces & Acceleration */}
      <div className="space-y-1 rounded-xl border border-white/8 border-l-2 border-l-rose-400 bg-[#111317] p-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-400">
          3. Resistive Forces & Longitudinal Acceleration
        </div>
        <KaTeXBlock
          tex={`F_{\\text{roll}} = C_{rr}\\,m\\,g\\cos\\alpha = (${preset.rollingResistanceCoeff})(${massKg.toFixed(0)})(${GRAVITY_MS2})\\cos(${gradeRad.toFixed(3)}) = ${f.rollingResistanceN.toFixed(1)}\\;\\text{N}`}
        />
        <KaTeXBlock
          tex={`F_{\\text{drag}} = \\tfrac{1}{2}\\rho\\,C_d\\,A\\,v^2 = 0.5(${AIR_DENSITY_KGM3})(${dragCoeff.toFixed(2)})(${frontalAreaM2.toFixed(2)})(${simState.speedMs.toFixed(2)})^2 = ${f.aeroDragN.toFixed(1)}\\;\\text{N}`}
        />
        <KaTeXBlock
          tex={`F_{\\text{grade}} = m\\,g\\sin\\alpha = (${massKg.toFixed(0)})(${GRAVITY_MS2})\\sin(${gradeRad.toFixed(3)}) = ${f.gradeForceN.toFixed(1)}\\;\\text{N}`}
        />
        <KaTeXBlock
          tex={`a = \\frac{F_t - (F_{\\text{roll}} + F_{\\text{drag}} + F_{\\text{grade}})}{m} = \\frac{${f.tractiveForceN.toFixed(1)} - ${f.totalResistanceN.toFixed(1)}}{${massKg.toFixed(0)}} = ${simState.accelerationMs2.toFixed(2)}\\;\\text{m/s}^2`}
        />
      </div>
    </div>
  );
}
