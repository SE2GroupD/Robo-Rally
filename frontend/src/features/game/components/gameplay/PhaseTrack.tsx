import { cn } from '../../../../utils/cn';

export type RoundPhase = 'program' | 'activate';

const PHASES: { id: RoundPhase; label: string }[] = [
  { id: 'program', label: 'Program' },
  { id: 'activate', label: 'Activate' },
];

/** The two halves of every round, with the current one lit. */
export function PhaseTrack({ phase }: { phase: RoundPhase }) {
  return (
    <ol aria-label="Round phase" className="m-0 flex shrink-0 list-none items-center gap-1.5 p-0">
      {PHASES.map(({ id, label }, index) => (
        <li key={id} aria-current={id === phase ? 'step' : undefined} className="flex items-center gap-1.5">
          {index > 0 && <span className="h-px w-4 bg-white/15" aria-hidden="true" />}
          <span
            className={cn(
              'rounded-md px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.18em] transition-colors duration-300',
              id === phase
                ? 'bg-hazard text-text-dark shadow-[0_0_14px_rgba(246,201,69,0.55)]'
                : 'bg-white/[0.04] text-metal ring-1 ring-white/10',
            )}
          >
            {label}
          </span>
        </li>
      ))}
    </ol>
  );
}
