import { useEffect, type RefObject } from 'react';

/**
 * Roving tabindex keyboard navigation (`ArrowLeft`/`ArrowRight`/`ArrowUp`/`ArrowDown`/`Home`/`End`)
 * for `role="toolbar"` and `role="tablist"` containers, resilient to dynamically mounted buttons.
 */
export function useToolbarRoving(barRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;

    const getItems = () =>
      Array.from(
        bar.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [role="button"]:not([aria-disabled="true"]), [role="tab"]:not([aria-disabled="true"])',
        ),
      );

    const syncTabStops = () => {
      const items = getItems();
      if (items.length === 0) return;
      const active =
        items.find((el) => el === document.activeElement) ??
        items.find((el) => el.getAttribute('tabindex') === '0') ??
        items[0];
      items.forEach((el) => {
        el.tabIndex = el === active ? 0 : -1;
      });
    };

    syncTabStops();

    const observer = new MutationObserver(syncTabStops);
    observer.observe(bar, { childList: true, subtree: true });

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const items = getItems();
      if (!items.includes(target)) return;
      items.forEach((el) => {
        el.tabIndex = el === target ? 0 : -1;
      });
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const items = getItems();
      if (items.length === 0) return;
      const activeIdx = items.indexOf(document.activeElement as HTMLElement);
      if (activeIdx === -1) return;

      const vertical = bar.getAttribute('aria-orientation') === 'vertical';
      const rtl = getComputedStyle(bar).direction === 'rtl';
      const steps: Record<string, number> = vertical
        ? { ArrowDown: 1, ArrowUp: -1 }
        : { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 };

      let nextIdx: number | null = null;
      if (e.key in steps) {
        nextIdx = (activeIdx + steps[e.key] + items.length) % items.length;
      } else if (e.key === 'Home') {
        nextIdx = 0;
      } else if (e.key === 'End') {
        nextIdx = items.length - 1;
      }

      if (nextIdx !== null) {
        e.preventDefault();
        items.forEach((el, idx) => {
          el.tabIndex = idx === nextIdx ? 0 : -1;
        });
        items[nextIdx]?.focus();
      }
    };

    bar.addEventListener('focusin', handleFocusIn);
    bar.addEventListener('keydown', handleKeyDown);
    return () => {
      observer.disconnect();
      bar.removeEventListener('focusin', handleFocusIn);
      bar.removeEventListener('keydown', handleKeyDown);
    };
  }, [barRef]);
}
