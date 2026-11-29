import { cn } from '../../../../../utils/cn';

interface RegisterButtonsProps {
  completed?: boolean;
  onSubmit: () => void;
  onClear: () => void;
  selectedCount: number;
  isSubmitting: boolean;
  isLockedIn: boolean;
  isUnavailable?: boolean;
}

export function RegisterButtons({
  completed = false,
  onSubmit,
  onClear,
  selectedCount,
  isSubmitting,
  isLockedIn,
  isUnavailable = false,
}: RegisterButtonsProps) {
  const isSubmitDisabled = completed || isSubmitting || isLockedIn || isUnavailable || selectedCount < 5;
  const isClearDisabled = completed || isSubmitting || isLockedIn || isUnavailable || selectedCount === 0;

  return (
    <fieldset
      aria-label="Program actions"
      className="grid min-w-0 grid-cols-[112px_72px_minmax(0,1fr)] items-center gap-2 border-0 p-0"
    >
      <button
        data-ready
        type="button"
        onClick={onSubmit}
        disabled={isSubmitDisabled}
        aria-busy={isSubmitting}
        className={cn(
          'pointer-events-auto min-h-11 cursor-pointer rounded-lg border border-robot-orange bg-robot-orange px-3 text-sm font-black uppercase tracking-[0.2em] text-text-light',
          'transition-[translate,background-color] duration-150 enabled:hover:-translate-y-0.5 enabled:hover:bg-[#f2833f] enabled:active:translate-y-0 enabled:active:bg-[#c95d1f] motion-reduce:transition-none',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard',
          'disabled:cursor-not-allowed disabled:border-robot-orange/35 disabled:bg-robot-orange/15 disabled:text-orange-200/60',
          isLockedIn && 'disabled:border-emerald-400/50 disabled:bg-emerald-500/10 disabled:text-emerald-300',
          !isSubmitDisabled && 'game-ready-pulse',
        )}
      >
        {completed ? 'Match complete' : isSubmitting ? 'Submitting…' : isLockedIn ? 'Ready ✓' : 'Ready'}
      </button>
      <button
        type="button"
        onClick={onClear}
        disabled={isClearDisabled}
        className="pointer-events-auto min-h-11 cursor-pointer rounded-lg border border-white/15 bg-transparent px-3 text-sm font-bold text-metal-light transition-[translate,background-color,border-color] duration-150 enabled:hover:-translate-y-0.5 enabled:hover:border-metal-light enabled:hover:bg-metal-ghost enabled:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard disabled:cursor-not-allowed disabled:border-white/5 disabled:text-slate-600 motion-reduce:transition-none"
      >
        Clear
      </button>
      <span aria-live="polite" className="text-[10px] uppercase tracking-wider text-text-muted">
        {completed
          ? 'Final program'
          : isSubmitting
            ? 'Submitting program'
            : isLockedIn
              ? 'Program locked in'
              : isUnavailable
                ? 'Waiting for game state'
                : 'Runs left → right'}
      </span>
    </fieldset>
  );
}
