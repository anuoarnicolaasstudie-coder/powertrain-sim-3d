import { useRef } from 'react';
import { useToolbarRoving } from '../hooks/useToolbarRoving';

export type HudTab = 'controls' | 'math' | 'charts' | 'presets';

interface HudTabBarProps {
  activeTab: HudTab;
  onSelectTab: (tab: HudTab) => void;
}

const TABS: ReadonlyArray<readonly [HudTab, string]> = [
  ['controls', 'Controls'],
  ['math', 'Math'],
  ['charts', 'Charts'],
  ['presets', 'Presets'],
];

export function HudTabBar({ activeTab, onSelectTab }: HudTabBarProps) {
  const tabListRef = useRef<HTMLDivElement>(null);
  useToolbarRoving(tabListRef);

  return (
    <div
      ref={tabListRef}
      role="tablist"
      aria-label="Study HUD sections"
      className="grid select-none grid-cols-4 border-b border-[#303030] bg-[#202020] text-[12px] font-semibold uppercase tracking-[0.65px]"
    >
      {TABS.map(([tabId, label]) => (
        <button
          key={tabId}
          type="button"
          role="tab"
          aria-selected={activeTab === tabId}
          onClick={() => onSelectTab(tabId)}
          className={`border-b-2 py-3 transition ${
            activeTab === tabId
              ? 'border-[#da291c] bg-[#181818] text-white'
              : 'border-transparent text-[#969696] hover:text-white'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
