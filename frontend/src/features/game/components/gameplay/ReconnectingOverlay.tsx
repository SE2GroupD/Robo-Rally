import { Button } from '../../../../foundation/components/button/Button';

interface ReconnectingOverlayProps {
  message: string;
  onBackToMenu?: () => void;
}

export function ReconnectingOverlay({ message, onBackToMenu }: ReconnectingOverlayProps) {
  return (
    <div
      aria-label="Reconnecting to game"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-sm overflow-clip rounded-2xl bg-linear-to-b from-slate-900/95 to-slate-950/95 text-center text-text-light ring-1 ring-hazard/40 shadow-[0_0_80px_rgba(246,201,69,0.16),0_24px_64px_rgba(0,0,0,0.85)]">
        <div
          aria-hidden="true"
          className="game-tape-march h-1.5 bg-[repeating-linear-gradient(135deg,var(--color-hazard)_0_10px,var(--color-text-dark)_10px_20px)] opacity-80"
        />
        <div className="flex flex-col items-center gap-4 px-6 py-7">
          <div className="relative flex h-12 w-12 items-center justify-center" aria-hidden="true">
            <span className="h-12 w-12 animate-spin rounded-full border-[3px] border-white/15 border-t-hazard motion-reduce:animate-none" />
            <span className="absolute h-2.5 w-2.5 animate-pulse rounded-full bg-hazard shadow-[0_0_10px_rgba(246,201,69,0.9)]" />
          </div>
          <p className="m-0 inline-flex items-center gap-2 rounded-full bg-hazard/10 px-3.5 py-1 text-[11px] font-black uppercase tracking-[0.22em] text-hazard ring-1 ring-hazard/40">
            Reconnecting
          </p>
          <p role="alert" className="m-0 text-sm font-medium text-text-light">
            {message}
          </p>
          {onBackToMenu && (
            <Button onClick={onBackToMenu} variant="secondary" size="small" className="mt-1 w-full">
              Back to Menu
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
