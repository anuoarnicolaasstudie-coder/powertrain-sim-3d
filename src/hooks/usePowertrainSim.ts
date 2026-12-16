import { useCallback, useEffect, useRef, useState } from 'react';
import { computeEvDriveTelemetry } from '../physics/evDrive';
import { computeIceCycleTelemetry } from '../physics/iceCycle';
import { computePowertrainStep } from '../physics/solver';
import { createInitialThermalState, stepThermalState } from '../physics/thermal';
import type { SimInputs, SimState, ThermalState, VehiclePreset } from '../types/powertrain';

export function usePowertrainSim(
  activePreset: VehiclePreset,
  inputs: SimInputs,
  paused: boolean,
  timeScale: number,
) {
  const speedRef = useRef(0);
  const initialState = computePowertrainStep(activePreset, inputs, 0, 0, 0);
  const simStateRef = useRef<SimState>(initialState);
  const thermalRef = useRef<ThermalState>(createInitialThermalState(activePreset.mode));

  const [hudState, setHudState] = useState<SimState>(initialState);
  const [hudThermal, setHudThermal] = useState<ThermalState>(thermalRef.current);

  const presetRef = useRef(activePreset);
  const inputsRef = useRef(inputs);
  const pausedRef = useRef(paused);
  const timeScaleRef = useRef(timeScale);

  presetRef.current = activePreset;
  inputsRef.current = inputs;
  pausedRef.current = paused;
  timeScaleRef.current = timeScale;

  useEffect(() => {
    const next = computePowertrainStep(
      activePreset,
      inputs,
      speedRef.current,
      0,
      simStateRef.current.accelerationMs2,
    );
    simStateRef.current = next;
    setHudState(next);
  }, [activePreset, inputs]);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastHudSync = 0;

    const tick = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const clampedDt = Math.min(Math.max(rawDt, 0), 0.05);
      const effectiveDt = pausedRef.current ? 0 : clampedDt * timeScaleRef.current;

      const curPreset = presetRef.current;
      const curInputs = inputsRef.current;
      const nextState = computePowertrainStep(
        curPreset,
        curInputs,
        speedRef.current,
        effectiveDt,
        simStateRef.current.accelerationMs2,
      );
      speedRef.current = nextState.speedMs;
      simStateRef.current = nextState;

      if (effectiveDt > 0) {
        if (curPreset.mode === 'ICE') {
          const iceT = computeIceCycleTelemetry(
            curPreset,
            nextState.engineRpm,
            nextState.engineTorqueNm,
            curInputs.throttle,
          );
          thermalRef.current = stepThermalState(
            thermalRef.current,
            iceT.heatRejectionW,
            0,
            0,
            nextState.speedMs,
            effectiveDt,
            'ICE',
          );
        } else {
          const evT = computeEvDriveTelemetry(
            curPreset,
            nextState.engineRpm,
            nextState.engineTorqueNm,
            thermalRef.current.batterySoc,
          );
          const capKwh = curPreset.evElectrics?.batteryCapacityKwh ?? 65;
          thermalRef.current = stepThermalState(
            thermalRef.current,
            evT.heatRejectionW,
            evT.electricalPowerW,
            capKwh,
            nextState.speedMs,
            effectiveDt,
            'EV',
          );
        }
      }

      if (now - lastHudSync >= 50) {
        lastHudSync = now;
        setHudState(nextState);
        setHudThermal(thermalRef.current);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const resetForPreset = useCallback((nextPreset: VehiclePreset, nextInputs: SimInputs) => {
    speedRef.current = 0;
    const nextState = computePowertrainStep(nextPreset, nextInputs, 0, 0, 0);
    const nextTherm = createInitialThermalState(nextPreset.mode);
    simStateRef.current = nextState;
    thermalRef.current = nextTherm;
    setHudState(nextState);
    setHudThermal(nextTherm);
  }, []);

  const resetSpeed = useCallback(() => {
    speedRef.current = 0;
    const next = computePowertrainStep(presetRef.current, inputsRef.current, 0, 0, 0);
    simStateRef.current = next;
    setHudState(next);
  }, []);

  return { simStateRef, hudState, hudThermal, resetForPreset, resetSpeed };
}
