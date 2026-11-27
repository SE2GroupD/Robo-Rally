import { useEffect, useRef, useState } from 'react';
import { cn } from '../../../../utils/cn';
import { playSound } from '../../hooks/useSound';
import type { BoardStateDto } from '../../types/GameStateDto';

interface ChoiceTimerProps {
  state: BoardStateDto;
}

/** Shared server deadline and result, shown above the board rather than inside the round status. */
export function ChoiceTimer({ state }: ChoiceTimerProps) {
  const choice = state.pendingChoices.find((item) => item.kind !== 'REBOOT_DIRECTION' && item.deadline);
  const deadline = choice?.deadline;
  const [now, setNow] = useState(() => Date.now());
  const lastBeep = useRef<{ deadline: string; second: number } | null>(null);
  const timedOut = state.timedOutChoicePlayerId;
  const timeoutKey = timedOut ? `${state.round}/${timedOut}/${state.timedOutChoiceCard ?? ''}` : null;
  const [dismissedTimeout, setDismissedTimeout] = useState<string | null>(null);
  const showTimeout = timeoutKey !== null && timeoutKey !== dismissedTimeout;

  useEffect(() => {
    if (!timeoutKey) return;
    const timer = window.setTimeout(() => setDismissedTimeout(timeoutKey), 3000);
    return () => window.clearTimeout(timer);
  }, [timeoutKey]);

  useEffect(() => {
    if (!deadline) return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 200);
    return () => window.clearInterval(timer);
  }, [deadline]);

  const seconds = deadline ? Math.max(0, Math.ceil((Date.parse(deadline) - now) / 1000)) : null;
  useEffect(() => {
    if (!deadline || seconds === null || seconds < 1 || seconds > 5) return;
    if (lastBeep.current?.deadline === deadline && lastBeep.current.second === seconds) return;
    lastBeep.current = { deadline, second: seconds };
    playSound('countdown');
  }, [deadline, seconds]);

  if (!choice && !showTimeout) return null;
  const urgent = seconds !== null && seconds <= 5;

  return (
    <aside
      className="pointer-events-none absolute right-4 top-24 z-40 flex w-56 max-w-[40vw] flex-col items-end gap-3"
      aria-label="Interactive choice timer"
    >
      {choice && seconds !== null && (
        <div className="flex w-full items-center gap-3 rounded-2xl border border-slate-600 bg-slate-950/95 p-3 shadow-[0_12px_32px_rgba(0,0,0,0.55)]">
          <div className="min-w-0 flex-1">
            <p className="m-0 text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">Time remaining</p>
          </div>
          <div className="relative grid h-16 w-16 shrink-0 place-items-center">
            <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
              <circle cx="32" cy="32" r="28" fill="none" stroke="#24324b" strokeWidth="4" />
              <circle
                cx="32"
                cy="32"
                r="28"
                fill="none"
                stroke={urgent ? '#f87171' : '#22d3ee'}
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={`${Math.min(1, seconds / 15) * 176} 176`}
              />
            </svg>
            <span
              aria-label={`${seconds} seconds remaining`}
              className={cn('text-2xl font-black tabular-nums', urgent ? 'text-red-400' : 'text-cyan-300')}
            >
              {seconds}
              <span className="text-xs">s</span>
            </span>
          </div>
        </div>
      )}
      {showTimeout && (
        <output className="rounded-full border border-amber-400/60 bg-slate-950/95 px-5 py-3 text-sm font-black uppercase tracking-[0.12em] text-amber-300 shadow-[0_12px_32px_rgba(0,0,0,0.55)]">
          Time is up
        </output>
      )}
    </aside>
  );
}
