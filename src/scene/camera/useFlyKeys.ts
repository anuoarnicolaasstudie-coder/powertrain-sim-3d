import { useEffect, useRef } from 'react';
import { isFlyKey } from './freeCamera';

interface FlyKeys {
  held: Set<string>;
  fast: boolean;
}

/** True when the focused control needs this key itself: typing, picking a preset, or arrow navigation. */
function isKeyTaken(target: EventTarget | null, code: string): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.closest('select, textarea')) return true;
  const input = target.closest('input');
  if (input && input.type !== 'range') return true;
  return code.startsWith('Arrow') && Boolean(input ?? target.closest('[role="toolbar"], [role="tablist"], aside'));
}

/** Tracks the held W A S D / Q E / arrow keys by physical position, so other keyboard layouts work too. */
export function useFlyKeys() {
  const keys = useRef<FlyKeys>({ held: new Set(), fast: false });

  useEffect(() => {
    const state = keys.current;
    const handleDown = (e: KeyboardEvent) => {
      state.fast = e.shiftKey;
      if (!isFlyKey(e.code) || e.ctrlKey || e.metaKey || e.altKey || isKeyTaken(e.target, e.code)) return;
      if (e.code.startsWith('Arrow')) e.preventDefault();
      state.held.add(e.code);
    };
    const handleUp = (e: KeyboardEvent) => {
      state.fast = e.shiftKey;
      state.held.delete(e.code);
      // macOS sends no keyup for keys released while Command is down
      if (e.key === 'Meta') state.held.clear();
    };
    const release = () => state.held.clear();

    window.addEventListener('keydown', handleDown);
    window.addEventListener('keyup', handleUp);
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', release);
    return () => {
      release();
      window.removeEventListener('keydown', handleDown);
      window.removeEventListener('keyup', handleUp);
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', release);
    };
  }, []);

  return keys;
}
