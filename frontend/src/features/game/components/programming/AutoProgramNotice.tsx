import { useEffect, useState } from 'react';
import { CARD_LABELS } from '../../data/cardLabels';
import type { PlayerHandDto } from '../../types/PlayerHandDto';

/** The server sends this result only to the player whose program was completed. */
export function AutoProgramNotice({ hand }: { hand?: PlayerHandDto | null }) {
  const program = hand?.autoProgram ?? [];
  const indexes = hand?.autoRegisterIndexes ?? [];
  const key = indexes.length ? JSON.stringify([hand?.autoProgramRound, program, indexes]) : '';
  const [dismissed, setDismissed] = useState('');
  useEffect(() => {
    if (!key) return;
    const timer = window.setTimeout(() => setDismissed(key), 10_000);
    return () => window.clearTimeout(timer);
  }, [key]);
  if (!key || dismissed === key) return null;

  return (
    <section
      aria-label="Automatically filled registers"
      className="w-72 max-w-full overflow-hidden rounded-2xl border border-amber-400/50 bg-slate-950/95 p-4 text-slate-100 shadow-[0_12px_32px_rgba(0,0,0,0.55)]"
    >
      <p className="m-0 mb-2 text-xs font-black uppercase tracking-[0.16em] text-amber-300">Time is up</p>
      <h2 className="m-0 text-base font-bold text-white">Your program was completed</h2>
      <p className="mb-2 mt-1 text-sm text-slate-300">Time ran out. These cards were placed for you:</p>
      <ul className="m-0 list-none space-y-1 rounded-lg bg-white/5 p-3 text-sm font-semibold">
        {indexes.map((index) => (
          <li key={index}>
            Register {index + 1}: {CARD_LABELS[program[index]] ?? 'Unknown card'}
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => setDismissed(key)}
        className="mt-3 rounded-lg border border-slate-500 px-3 py-1 text-sm font-bold text-white hover:border-cyan-300 focus-visible:outline-2 focus-visible:outline-cyan-300"
      >
        Dismiss
      </button>
    </section>
  );
}
