import type { PartInspectionInfo } from './partCatalog';

interface PartInspectorOverlayProps {
  info: PartInspectionInfo | null;
  pinned: boolean;
  onClear: () => void;
}

export function PartInspectorOverlay({ info, pinned, onClear }: PartInspectorOverlayProps) {
  if (!info) return null;

  return (
    <div className="pointer-events-auto absolute top-14 right-3 z-20 w-[356px] max-w-[calc(100vw-24px)] rounded-none border border-[#303030] bg-[#181818]/95 shadow-2xl backdrop-blur-sm sm:top-16 sm:right-4">
      <div className={`h-[2px] w-full ${pinned ? 'bg-[#da291c]' : 'bg-[#f6e500]'}`} />
      <div className="flex items-start justify-between gap-2 border-b border-[#303030] px-3 py-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[1px] text-[#969696]">
            <span className={pinned ? 'text-[#da291c]' : 'text-[#f6e500]'}>
              {pinned ? 'PINNED PART' : 'INSPECTOR'}
            </span>
            <span>·</span>
            <span className="text-[#8f8f8f]">{info.id}</span>
          </div>
          <div className="text-[13px] font-medium leading-snug text-white">{info.title}</div>
          <div className="text-[10px] uppercase tracking-[0.8px] text-[#8f8f8f]">
            {info.subsystem}
          </div>
        </div>
        {pinned && (
          <button
            type="button"
            onClick={onClear}
            aria-label="Close part inspector"
            className="shrink-0 border border-[#303030] bg-[#202020] px-1.5 py-0.5 font-mono text-[10px] text-[#969696] transition hover:border-white hover:text-white"
          >
            ×
          </button>
        )}
      </div>

      <div className="space-y-1.5 border-b border-[#303030] bg-[#202020] px-3 py-2 text-[11px]">
        <div className="flex items-start justify-between gap-3">
          <span className="shrink-0 text-[10px] uppercase tracking-[0.8px] text-[#8f8f8f]">
            Material
          </span>
          <span className="text-right font-mono text-[10px] leading-snug text-white">
            {info.material}
          </span>
        </div>
        <div className="flex items-start justify-between gap-3">
          <span className="shrink-0 text-[10px] uppercase tracking-[0.8px] text-[#8f8f8f]">
            Spec
          </span>
          <span className="text-right font-mono text-[10px] leading-snug text-[#4c98b9]">
            {info.dimension}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-px bg-[#303030]">
        {info.telemetry.map((datum) => (
          <div key={datum.label} className="bg-[#181818] px-2.5 py-1.5">
            <div className="text-[9px] font-semibold uppercase tracking-[0.8px] text-[#8f8f8f]">
              {datum.label}
            </div>
            <div className="mt-0.5 whitespace-nowrap font-mono text-[11px] font-semibold tabular-nums text-white">
              {datum.value}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
