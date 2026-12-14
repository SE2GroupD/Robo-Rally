import { Button } from '../../../../../foundation/components/button/Button';
import { cn } from '../../../../../utils/cn';

interface LaunchBarProps {
  isHost: boolean;
  busy: boolean;
  /** Why the room cannot start even with automatic selections. */
  startBlockReason: string | null;
  missingSelections: boolean;
  /** What this guest still has to choose, or null once they are ready. */
  setupReason: string | null;
  onStart: () => void;
  onLeave: () => void;
}

/** The bottom of the lobby: what the room is waiting for, Start Battle for the host and Leave Room. */
export function LaunchBar({ isHost, busy, startBlockReason, missingSelections, setupReason, onStart, onLeave }: LaunchBarProps) {
  // The host waits for the whole room; a guest first sees what they still have to choose.
  const blockReason = isHost ? startBlockReason : setupReason;
  const ready = !blockReason && !(isHost && missingSelections);
  const status =
    blockReason ??
    (!isHost
      ? 'Waiting for the host to start the battle.'
      : missingSelections
        ? 'Starting now will randomly assign missing robots and start tiles.'
        : 'All pilots are ready. Start when you are.');

  return (
    <section
      aria-label="Battle launch"
      className="lobby-fade-in mt-2 rounded-xl bg-slate-950/70 p-4 ring-1 ring-white/5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_10px_30px_rgba(0,0,0,0.35)] sm:p-5"
    >
      <div className="flex items-center justify-center gap-2.5">
        <span
          className={cn(
            'h-2.5 w-2.5 shrink-0 rounded-full',
            ready
              ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]'
              : 'animate-pulse bg-amber-300 motion-reduce:animate-none',
          )}
          aria-hidden="true"
        />
        <output className={cn('m-0 text-center text-sm font-medium', ready ? 'text-emerald-300' : 'text-amber-200')}>
          {status}
        </output>
      </div>

      <div className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:justify-center">
        <Button disabled={busy} onClick={onLeave} variant="secondary" className="sm:w-44">
          Leave Room
        </Button>
        {isHost && (
          <Button
            size="large"
            disabled={busy || Boolean(startBlockReason)}
            onClick={onStart}
            className={cn(
              'flex-1 border-robot-orange bg-robot-orange uppercase tracking-[0.2em] text-text-light shadow-[0_0_22px_rgba(231,111,40,0.45)]',
              'hover:bg-[#f2833f] focus-visible:bg-[#f2833f] active:border-robot-orange active:bg-[#c95d1f]',
              'disabled:border-white/10 disabled:bg-white/[0.04] disabled:text-text-muted',
            )}
          >
            Start Battle
          </Button>
        )}
      </div>
      {isHost && <p className="mb-0 mt-3 text-center text-xs text-text-muted">Leaving closes this room for everyone.</p>}
    </section>
  );
}
