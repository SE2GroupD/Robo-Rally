interface MapZoomControlsProps {
  onZoomIn: () => void;
  onZoomOut: () => void;
  canZoomIn: boolean;
  canZoomOut: boolean;
}

export function MapZoomControls({ onZoomIn, onZoomOut, canZoomIn, canZoomOut }: MapZoomControlsProps) {
  return (
    <div
      className="absolute right-4 top-4 z-20 flex gap-1.5 rounded-xl bg-slate-950/80 p-1.5 ring-1 ring-white/5 shadow-[0_8px_20px_rgba(0,0,0,0.45)] backdrop-blur-sm"
      title="Use Ctrl/Cmd + mouse wheel or a trackpad pinch to zoom the board."
    >
      <button
        aria-label="Zoom out"
        type="button"
        onClick={onZoomOut}
        disabled={!canZoomOut}
        className="h-9 w-9 cursor-pointer rounded-lg bg-slate-800/80 text-lg font-bold leading-none text-metal-light ring-1 ring-white/10 transition-[translate,background-color,color] duration-150 enabled:hover:-translate-y-0.5 enabled:hover:bg-slate-700 enabled:hover:text-hazard focus-visible:outline-2 focus-visible:outline-hazard disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none"
      >
        −
      </button>
      <button
        aria-label="Zoom in"
        type="button"
        onClick={onZoomIn}
        disabled={!canZoomIn}
        className="h-9 w-9 cursor-pointer rounded-lg bg-slate-800/80 text-lg font-bold leading-none text-metal-light ring-1 ring-white/10 transition-[translate,background-color,color] duration-150 enabled:hover:-translate-y-0.5 enabled:hover:bg-slate-700 enabled:hover:text-hazard focus-visible:outline-2 focus-visible:outline-hazard disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none"
      >
        +
      </button>
    </div>
  );
}
