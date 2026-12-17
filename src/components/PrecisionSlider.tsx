import { useId, type CSSProperties } from 'react';

interface PrecisionSliderProps {
  label: React.ReactNode;
  displayValue: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  value: number;
  accentHex: string;
  onChange: (value: number) => void;
  compact?: boolean;
}

export function PrecisionSlider({
  label,
  displayValue,
  valueText,
  min,
  max,
  step,
  value,
  accentHex,
  onChange,
  compact = false,
}: PrecisionSliderProps) {
  const inputId = useId();
  const span = Math.max(1e-6, max - min);
  const progressPct = Math.max(0, Math.min(100, ((value - min) / span) * 100));

  return (
    <div>
      <div className={`${compact ? 'mb-1' : 'mb-1.5'} flex items-center justify-between text-xs`}>
        <label
          htmlFor={inputId}
          className={
            compact
              ? 'cursor-pointer text-[#969696]'
              : 'cursor-pointer text-[11px] font-semibold uppercase tracking-[1.1px] text-[#969696]'
          }
        >
          {label}
        </label>
        <span className="font-mono font-semibold tabular-nums text-white">{displayValue}</span>
      </div>
      <input
        id={inputId}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={valueText}
        onChange={(e) => onChange(Number(e.target.value))}
        style={
          {
            '--slider-accent': accentHex,
            '--slider-progress': `${progressPct.toFixed(2)}%`,
          } as CSSProperties
        }
        className="sim-slider"
      />
    </div>
  );
}
