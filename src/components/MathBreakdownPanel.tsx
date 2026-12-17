import { useMemo } from 'react';
import katex from 'katex';
import { AIR_DENSITY_KGM3, GRAVITY_MS2, resolveVehicleParams } from '../physics/solver';
import type { SimInputs, SimState, ThermalState, VehiclePreset } from '../types/powertrain';
import { ChassisDynamicsMathCard } from './ChassisDynamicsMathCard';
import { ThermodynamicsMathCard } from './ThermodynamicsMathCard';

interface MathBreakdownPanelProps {
  preset: VehiclePreset;
  inputs: SimInputs;
  simState: SimState;
  thermalState: ThermalState;
}

function KaTeXBlock({ tex, displayMode = true }: { tex: string; displayMode?: boolean }) {
  const html = useMemo(
    () => katex.renderToString(tex, { throwOnError: false, displayMode }),
    [tex, displayMode],
  );
  return <div className="max-w-full min-w-0 overflow-x-auto py-0.5" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function MathBreakdownPanel({ preset, inputs, simState, thermalState }: MathBreakdownPanelProps) {
  const p = resolveVehicleParams(preset, inputs);
  const gradeRad = inputs.roadGradeRad;
  const f = simState.forces;

  const isStaticEquilibrium =
    simState.speedMs === 0 && Math.abs(simState.accelerationMs2) < 1e-6;
  const isEngineBraking = simState.engineBrakingTorqueNm > 0.1;
  const isBraking = simState.brakes.totalBrakeForceN > 1;

  const symbols: Array<{ id: string; label: React.ReactNode; val: string; unit: string }> = [
    { id: 'N', label: 'N', val: simState.engineRpm.toFixed(0), unit: 'RPM' },
    { id: 'we', label: <>ω<sub>e</sub></>, val: simState.engineOmegaRadS.toFixed(2), unit: 'rad/s' },
    { id: 'Te', label: <>T<sub>e</sub></>, val: simState.engineTorqueNm.toFixed(1), unit: 'N·m' },
    { id: 'Pe', label: <>P<sub>e</sub></>, val: simState.enginePowerW.toFixed(0), unit: 'W' },
    { id: 'meq', label: <>m<sub>eq</sub></>, val: simState.equivalentMassKg.toFixed(1), unit: 'kg' },
    { id: 'itot', label: <>i<sub>tot</sub></>, val: simState.totalRatio.toFixed(2), unit: '—' },
    { id: 'Ftmax', label: <>F<sub>t,max</sub></>, val: simState.maxTractiveForceN.toFixed(0), unit: 'N' },
    { id: 'Ft', label: <>F<sub>t</sub></>, val: f.tractiveForceN.toFixed(0), unit: 'N' },
    { id: 'ww', label: <>ω<sub>w</sub></>, val: simState.wheelOmegaRadS.toFixed(2), unit: 'rad/s' },
    { id: 'v', label: 'v', val: simState.speedMs.toFixed(2), unit: 'm/s' },
    { id: 'a_rad', label: 'α', val: gradeRad.toFixed(3), unit: 'rad' },
    { id: 'accel', label: 'a', val: simState.accelerationMs2.toFixed(2), unit: 'm/s²' },
  ];

  const hasStatus =
    simState.tractionLimited ||
    simState.clutchSlipping ||
    simState.revLimited ||
    isEngineBraking ||
    isBraking ||
    isStaticEquilibrium;

  return (
    <div className="space-y-4 text-xs">
      {hasStatus && (
        <div className="flex flex-wrap gap-1.5">
          {simState.tractionLimited && (
            <span className="border border-[#f13a2c] bg-[#f13a2c]/15 px-2 py-1 font-mono text-[10px] font-semibold tracking-[1px] text-[#f13a2c]">
              TRACTION LIMITED (<span className="normal-case">μ={p.tireFrictionCoeff.toFixed(2)}</span>)
            </span>
          )}
          {simState.clutchSlipping && (
            <span className="border border-[#f6e500] bg-[#f6e500]/10 px-2 py-1 font-mono text-[10px] font-semibold tracking-[1px] text-[#f6e500]">
              CLUTCH SLIP ({preset.idleRpm} RPM)
            </span>
          )}
          {isBraking && (
            <span className="border border-[#f13a2c] bg-[#f13a2c]/15 px-2 py-1 font-mono text-[10px] font-semibold tracking-[1px] text-[#f13a2c]">
              BRAKING ({(simState.brakes.brakePedal * 100).toFixed(0)}%)
            </span>
          )}
          {isEngineBraking && (
            <span className="border border-[#4c98b9] bg-[#4c98b9]/15 px-2 py-1 font-mono text-[10px] font-semibold tracking-[1px] text-[#4c98b9]">
              {preset.mode === 'EV' ? 'REGEN BRAKING' : 'ENGINE BRAKING'}
            </span>
          )}
          {simState.revLimited && (
            <span className="border border-[#da291c] bg-[#da291c]/20 px-2 py-1 font-mono text-[10px] font-semibold tracking-[1px] text-white">
              REV LIMITER
            </span>
          )}
          {isStaticEquilibrium && (
            <span className="border border-[#03904a] bg-[#03904a]/15 px-2 py-1 font-mono text-[10px] font-semibold tracking-[1px] text-[#03904a]">
              STATIC EQUILIBRIUM (<span className="normal-case">a = 0</span>)
            </span>
          )}
        </div>
      )}

      {/* Live SI Symbol Table */}
      <div className="border border-[#303030] bg-[#262626] p-3">
        <div className="mb-2.5 flex items-center justify-between text-[10px] font-semibold text-[#969696]">
          <span className="uppercase tracking-[1.1px]">Live SI State Vector</span>
          <span className="font-mono normal-case text-[#8f8f8f]">
            g={GRAVITY_MS2} · ρ={AIR_DENSITY_KGM3} · {p.drivetrainLayout}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          {symbols.map((item) => (
            <div key={item.id} className="border border-[#303030] bg-[#202020] px-2 py-1.5">
              <div className="font-mono text-[10px] text-[#8f8f8f]">{item.label}</div>
              <div className="whitespace-nowrap font-mono text-[11px] font-semibold tabular-nums text-white">
                {item.val} <span className="text-[9px] font-normal text-[#8f8f8f]">{item.unit}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Stage 1: Power Unit */}
      <div className="space-y-1 border border-[#303030] border-l-2 border-l-[#4c98b9] bg-[#262626] p-3">
        <div className="text-[11px] font-semibold uppercase tracking-[1.1px] text-[#4c98b9]">
          1. Power Unit Speed &amp; Mechanical Power
        </div>
        <KaTeXBlock
          tex={`\\omega_e = \\frac{2\\pi N}{60} = \\frac{2\\pi (${simState.engineRpm.toFixed(0)})}{60} = ${simState.engineOmegaRadS.toFixed(2)}\\;\\text{rad/s}`}
        />
        <KaTeXBlock
          tex={`P_e = T_e\\,\\omega_e = (${simState.engineTorqueNm.toFixed(1)})(${simState.engineOmegaRadS.toFixed(2)}) = ${simState.enginePowerW.toFixed(0)}\\;\\text{W}`}
        />
      </div>

      {/* Stage 2: Rotational Inertia, Driveline & Traction Limit */}
      <div className="space-y-1 border border-[#303030] border-l-2 border-l-[#03904a] bg-[#262626] p-3">
        <div className="text-[11px] font-semibold uppercase tracking-[1.1px] text-[#03904a]">
          2. Equivalent Mass, Driveline &amp; Traction Limit
        </div>
        <KaTeXBlock
          tex={`m_{\\text{eq}} = m + \\frac{I_w + I_e i_{\\text{tot}}^2 \\eta_t}{r_w^2} = ${simState.equivalentMassKg.toFixed(1)}\\;\\text{kg}`}
        />
        <KaTeXBlock
          tex={`F_{t,\\max} = ${simState.maxTractiveForceN.toFixed(1)}\\;\\text{N},\\quad F_t = ${f.tractiveForceN.toFixed(1)}\\;\\text{N}`}
        />
      </div>

      {/* Stage 3: Resistive Forces & RK4 Acceleration */}
      <div className="space-y-1 border border-[#303030] border-l-2 border-l-[#da291c] bg-[#262626] p-3">
        <div className="text-[11px] font-semibold uppercase tracking-[1.1px] text-[#da291c]">
          3. Resistive Forces &amp; Longitudinal Acceleration
        </div>
        <KaTeXBlock
          tex={`F_{\\text{roll}} = ${f.rollingResistanceN.toFixed(0)}\\;\\text{N},\\; F_{\\text{drag}} = ${f.aeroDragN.toFixed(0)}\\;\\text{N}`}
        />
        <KaTeXBlock
          tex={`F_{\\text{grade}} = ${f.gradeForceN.toFixed(0)}\\;\\text{N},\\; F_{\\text{res}} = ${f.totalResistanceN.toFixed(0)}\\;\\text{N}`}
        />
        <KaTeXBlock
          tex={`a = \\frac{F_t - F_{\\text{res}}}{m_{\\text{eq}}} = ${simState.accelerationMs2.toFixed(2)}\\;\\text{m/s}^2`}
        />
      </div>

      <ThermodynamicsMathCard
        preset={preset}
        inputs={inputs}
        simState={simState}
        thermalState={thermalState}
      />

      <ChassisDynamicsMathCard preset={preset} inputs={inputs} simState={simState} />
    </div>
  );
}
