import { useCallback, useEffect, useRef, useState } from 'react';
import { computeEvDriveTelemetry } from '../physics/evDrive';
import { computeIceCycleTelemetry } from '../physics/iceCycle';
import { computePowertrainStep } from '../physics/solver';
import { createInitialThermalState, stepThermalState } from '../physics/thermal';
import type { SimInputs, SimState, ThermalState, VehiclePreset } from '../types/powertrain';
import { useBenchmarks } from './useBenchmarks';

export function usePowertrainSim(
  activePreset: VehiclePreset,
  inputs: SimInputs,
  paused: boolean,
  timeScale: number,
  dynoPullActive: boolean,
  onAutoInputs: (updater: (prev: SimInputs) => SimInputs) => void,
) {
  const speedRef = useRef(0);
  const initialState = computePowertrainStep(activePreset, inputs, 0, 0, 0);
  const simStateRef = useRef<SimState>(initialState);
  const thermalRef = useRef<ThermalState>(createInitialThermalState(activePreset.mode));
  const shiftCooldownRef = useRef(0);

  const [hudState, setHudState] = useState<SimState>(initialState);
  const [hudThermal, setHudThermal] = useState<ThermalState>(thermalRef.current);
  const {
    hudBenchmarks,
    stepBenchmarks,
    syncBenchmarksHud,
    resetRunBenchmarks,
    resetDiscPeak,
  } = useBenchmarks();

  const presetRef = useRef(activePreset);
  const inputsRef = useRef(inputs);
  const pausedRef = useRef(paused);
  const timeScaleRef = useRef(timeScale);
  const dynoPullRef = useRef(dynoPullActive);
  const onAutoInputsRef = useRef(onAutoInputs);

  presetRef.current = activePreset;
  inputsRef.current = inputs;
  pausedRef.current = paused;
  timeScaleRef.current = timeScale;
  dynoPullRef.current = dynoPullActive;
  onAutoInputsRef.current = onAutoInputs;

  useEffect(() => {
    const next = computePowertrainStep(
      activePreset,
      inputs,
      speedRef.current,
      0,
      simStateRef.current.accelerationMs2,
      simStateRef.current,
      thermalRef.current,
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
      let curInputs = inputsRef.current;

      if (dynoPullRef.current && effectiveDt > 0) {
        shiftCooldownRef.current = Math.max(0, shiftCooldownRef.current - effectiveDt);
        const nextThrottle = curInputs.throttle < 1 ? Math.min(1, curInputs.throttle + clampedDt / 0.35) : 1;
        if (nextThrottle !== curInputs.throttle || (curInputs.brakePedal ?? 0) !== 0) {
          curInputs = { ...curInputs, throttle: nextThrottle, brakePedal: 0 };
          inputsRef.current = curInputs;
          if (now - lastHudSync >= 50 || nextThrottle >= 1) {
            onAutoInputsRef.current((prev) => ({ ...prev, throttle: nextThrottle, brakePedal: 0 }));
          }
        }
      }

      const prevSpeedMs = speedRef.current;
      const nextState = computePowertrainStep(
        curPreset,
        curInputs,
        prevSpeedMs,
        effectiveDt,
        simStateRef.current.accelerationMs2,
        simStateRef.current,
        thermalRef.current,
      );
      speedRef.current = nextState.speedMs;
      simStateRef.current = nextState;

      if (dynoPullRef.current && effectiveDt > 0) {
        const maxGearIdx = Math.max(0, curPreset.gearRatios.length - 1);
        if (
          curPreset.gearRatios.length > 1 &&
          curInputs.gearIndex < maxGearIdx &&
          nextState.engineRpm >= curPreset.redlineRpm * 0.97 &&
          shiftCooldownRef.current <= 0
        ) {
          const nextGear = curInputs.gearIndex + 1;
          shiftCooldownRef.current = 0.25;
          curInputs = { ...curInputs, gearIndex: nextGear, throttle: 1, brakePedal: 0 };
          inputsRef.current = curInputs;
          onAutoInputsRef.current((prev) => ({ ...prev, gearIndex: nextGear, throttle: 1, brakePedal: 0 }));
        }
      }

      if (effectiveDt > 0) {
        stepBenchmarks(prevSpeedMs, nextState, effectiveDt);
        if (curPreset.mode === 'ICE') {
          const iceT = computeIceCycleTelemetry(
            curPreset,
            nextState.engineRpm,
            nextState.engineTorqueNm,
            curInputs.throttle,
            nextState.turbo.boostPressurePa,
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
        syncBenchmarksHud();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [stepBenchmarks, syncBenchmarksHud]);

  const resetForPreset = useCallback((nextPreset: VehiclePreset, nextInputs: SimInputs) => {
    speedRef.current = 0;
    shiftCooldownRef.current = 0;
    const nextState = computePowertrainStep(nextPreset, nextInputs, 0, 0, 0);
    const nextTherm = createInitialThermalState(nextPreset.mode);
    simStateRef.current = nextState;
    thermalRef.current = nextTherm;
    setHudState(nextState);
    setHudThermal(nextTherm);
    resetRunBenchmarks(false);
  }, [resetRunBenchmarks]);

  const resetSpeed = useCallback((nextInputs?: SimInputs) => {
    speedRef.current = 0;
    shiftCooldownRef.current = 0;
    const targetInputs = nextInputs ?? inputsRef.current;
    inputsRef.current = targetInputs;
    const next = computePowertrainStep(presetRef.current, targetInputs, 0, 0, 0, undefined, thermalRef.current);
    simStateRef.current = next;
    setHudState(next);
    resetRunBenchmarks(true);
  }, [resetRunBenchmarks]);

  const resetThermal = useCallback(() => {
    const nextTherm = createInitialThermalState(presetRef.current.mode);
    thermalRef.current = nextTherm;
    setHudThermal(nextTherm);
    const curInputs = inputsRef.current;
    const resetDiscState = computePowertrainStep(
      presetRef.current,
      curInputs,
      speedRef.current,
      0,
      simStateRef.current.accelerationMs2,
    );
    simStateRef.current = resetDiscState;
    setHudState(resetDiscState);
    resetDiscPeak();
  }, [resetDiscPeak]);

  return {
    simStateRef,
    hudState,
    hudThermal,
    hudBenchmarks,
    resetForPreset,
    resetSpeed,
    resetThermal,
  };
}
