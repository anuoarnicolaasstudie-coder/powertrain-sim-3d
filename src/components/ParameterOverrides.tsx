import { useState } from 'react';
import type { SimInputs, SimOverrides, VehiclePreset } from '../types/powertrain';
import { PrecisionSlider } from './PrecisionSlider';

interface ParameterOverridesProps {
  activePreset: VehiclePreset;
  inputs: SimInputs;
  modeAccentHex: string;
  onChangeInputs: (next: SimInputs) => void;
}

const OVERRIDE_FIELDS: Array<{
  key: keyof SimOverrides;
  label: string;
  unit: string;
  unitSpeech: string;
  min: number;
  max: number;
  step: number;
  decimals: number;
  fallback: number;
}> = [
  { key: 'tireFrictionCoeff', label: 'Tire Grip μ', unit: '', unitSpeech: 'mu', min: 0.2, max: 1.2, step: 0.05, decimals: 2, fallback: 0.95 },
  { key: 'massKg', label: 'Mass m (kg)', unit: 'kg', unitSpeech: 'kilograms', min: 600, max: 3500, step: 25, decimals: 0, fallback: 1400 },
  { key: 'finalDriveRatio', label: 'Final Drive iᶠ', unit: '', unitSpeech: 'ratio', min: 2.0, max: 12.0, step: 0.1, decimals: 2, fallback: 4.1 },
  { key: 'dragCoeff', label: 'Drag Coeff Cᵈ', unit: '', unitSpeech: 'drag coefficient', min: 0.15, max: 0.65, step: 0.01, decimals: 2, fallback: 0.3 },
  { key: 'frontalAreaM2', label: 'Frontal Area A', unit: 'm²', unitSpeech: 'square meters', min: 1.4, max: 4.0, step: 0.05, decimals: 2, fallback: 2.25 },
];

export function ParameterOverrides({
  activePreset,
  inputs,
  modeAccentHex,
  onChangeInputs,
}: ParameterOverridesProps) {
  const [showOverrides, setShowOverrides] = useState(false);
  const overrides = inputs.overrides ?? {};

  const updateOverride = (key: keyof SimOverrides, value: number | undefined) => {
    onChangeInputs({ ...inputs, overrides: { ...overrides, [key]: value } });
  };

  return (
    <div className="border border-[#303030] bg-[#262626] p-4">
      <button
        type="button"
        aria-expanded={showOverrides}
        onClick={() => setShowOverrides((prev) => !prev)}
        className="flex w-full items-center justify-between text-[11px] font-semibold uppercase tracking-[1.1px] text-[#969696] hover:text-white"
      >
        <span>Parameter Overrides (SI)</span>
        <span className="font-mono text-sm text-white">{showOverrides ? '−' : '+'}</span>
      </button>

      {showOverrides && (
        <div className="mt-3 space-y-3 border-t border-[#303030] pt-3 text-xs">
          {OVERRIDE_FIELDS.map((field) => {
            const value = overrides[field.key] ?? activePreset[field.key] ?? field.fallback;
            const formatted = `${value.toFixed(field.decimals)}${field.unit ? ` ${field.unit}` : ''}`;
            return (
              <PrecisionSlider
                key={field.key}
                compact
                label={field.label}
                displayValue={formatted}
                valueText={`${value.toFixed(field.decimals)} ${field.unitSpeech}`}
                min={field.min}
                max={field.max}
                step={field.step}
                value={value}
                accentHex={modeAccentHex}
                onChange={(val) => updateOverride(field.key, val)}
              />
            );
          })}
          <button
            type="button"
            onClick={() => onChangeInputs({ ...inputs, overrides: undefined })}
            className="w-full border border-[#3d3d3d] bg-[#202020] py-2 text-[11px] font-bold uppercase tracking-[1.2px] text-white transition hover:border-white"
          >
            Reset Overrides
          </button>
        </div>
      )}
    </div>
  );
}
