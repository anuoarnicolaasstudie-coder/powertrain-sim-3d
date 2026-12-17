import { useCallback, useRef, useState } from 'react';
import type { SimState } from '../types/powertrain';

export interface PerformanceBenchmarks {
  zeroTo100Sec: number | null;
  hundredTo200Sec: number | null;
  peakBoostBar: number;
  peakAccelG: number;
  peakBrakeG: number;
  peakDiscTempC: number;
}

const V_100_MS = 100 / 3.6;
const V_200_MS = 200 / 3.6;
const GRAVITY_MS2 = 9.81;

function initialBenchmarks(discTempC = 25): PerformanceBenchmarks {
  return {
    zeroTo100Sec: null,
    hundredTo200Sec: null,
    peakBoostBar: 0,
    peakAccelG: 0,
    peakBrakeG: 0,
    peakDiscTempC: discTempC,
  };
}

export function useBenchmarks() {
  const clockRef = useRef(0);
  const armedRef = useRef(true);
  const t0Ref = useRef<number | null>(null);
  const t100Ref = useRef<number | null>(null);
  const benchRef = useRef<PerformanceBenchmarks>(initialBenchmarks());
  const [hudBenchmarks, setHudBenchmarks] = useState<PerformanceBenchmarks>(benchRef.current);

  const stepBenchmarks = useCallback(
    (prevSpeedMs: number, nextState: SimState, dt: number) => {
      if (dt <= 0) return;

      const prevTime = clockRef.current;
      const nextTime = prevTime + dt;
      clockRef.current = nextTime;

      const v0 = prevSpeedMs;
      const v1 = nextState.speedMs;

      if (v1 <= 0.15) {
        armedRef.current = true;
      }

      if (armedRef.current && t0Ref.current === null && v1 > 0.25 && nextState.accelerationMs2 > 0.1) {
        const frac = v1 > v0 ? Math.max(0, Math.min(1, (0.25 - v0) / (v1 - v0))) : 0;
        t0Ref.current = prevTime + dt * frac;
        armedRef.current = false;
      }

      const cur = benchRef.current;
      let changed = false;

      if (t0Ref.current !== null && t100Ref.current === null && v0 < V_100_MS && v1 >= V_100_MS) {
        const frac = Math.max(0, Math.min(1, (V_100_MS - v0) / Math.max(1e-6, v1 - v0)));
        t100Ref.current = prevTime + dt * frac;
        cur.zeroTo100Sec = Math.max(0.1, t100Ref.current - t0Ref.current);
        changed = true;
      }

      if (t100Ref.current !== null && cur.hundredTo200Sec === null && v0 < V_200_MS && v1 >= V_200_MS) {
        const frac = Math.max(0, Math.min(1, (V_200_MS - v0) / Math.max(1e-6, v1 - v0)));
        const t200 = prevTime + dt * frac;
        cur.hundredTo200Sec = Math.max(0.1, t200 - t100Ref.current);
        changed = true;
      }

      const boostBar = nextState.turbo.boostPressurePa / 1e5;
      if (boostBar > cur.peakBoostBar) {
        cur.peakBoostBar = boostBar;
        changed = true;
      }

      const g = nextState.accelerationMs2 / GRAVITY_MS2;
      if (g > cur.peakAccelG) {
        cur.peakAccelG = g;
        changed = true;
      }
      if (-g > cur.peakBrakeG) {
        cur.peakBrakeG = -g;
        changed = true;
      }

      if (nextState.brakes.discTempC > cur.peakDiscTempC) {
        cur.peakDiscTempC = nextState.brakes.discTempC;
        changed = true;
      }

      if (changed) {
        benchRef.current = { ...cur };
      }
    },
    [],
  );

  const syncBenchmarksHud = useCallback(() => {
    setHudBenchmarks({ ...benchRef.current });
  }, []);

  const resetRunBenchmarks = useCallback((preserveDiscTemp = true) => {
    armedRef.current = true;
    t0Ref.current = null;
    t100Ref.current = null;
    const discPeak = preserveDiscTemp ? benchRef.current.peakDiscTempC : 25;
    benchRef.current = initialBenchmarks(discPeak);
    setHudBenchmarks(benchRef.current);
  }, []);

  const resetDiscPeak = useCallback(() => {
    benchRef.current = { ...benchRef.current, peakDiscTempC: 25 };
    setHudBenchmarks(benchRef.current);
  }, []);

  return {
    benchRef,
    hudBenchmarks,
    stepBenchmarks,
    syncBenchmarksHud,
    resetRunBenchmarks,
    resetDiscPeak,
  };
}
