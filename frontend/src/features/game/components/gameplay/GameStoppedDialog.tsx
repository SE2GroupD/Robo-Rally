import { useEffect, useRef } from 'react';
import { Button } from '../../../../foundation/components/button/Button';

/** Shown when the race ends without a winner because fewer than 2 players are left. */
export function GameStoppedDialog({
  busy,
  error,
  canReplay,
  onWatchReplay,
  onLeave,
  onLeaveAnyway,
  variant = 'stopped',
  description,
}: {
  busy: boolean;
  error: string;
  canReplay: boolean;
  onWatchReplay: () => void;
  onLeave: () => void;
  onLeaveAnyway?: () => void;
  variant?: 'stopped' | 'replay-available';
  description?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const replayAvailable = variant === 'replay-available';

  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="game-stopped-title"
      aria-describedby="game-stopped-description"
      // There is no race left to go back to, so Escape does not close it.
      onCancel={(event) => event.preventDefault()}
      className="match-results-dialog m-auto w-[calc(100%-2rem)] max-w-md overflow-clip rounded-2xl bg-linear-to-b from-slate-900 to-slate-950 p-0 text-center text-text-light ring-1 ring-hazard/30 shadow-[0_0_90px_rgba(246,201,69,0.15),0_30px_80px_rgba(0,0,0,0.85)] backdrop:bg-black/80 backdrop:backdrop-blur-md"
    >
      <div
        aria-hidden="true"
        className="game-tape-march h-1.5 bg-[repeating-linear-gradient(135deg,var(--color-hazard)_0_10px,var(--color-text-dark)_10px_20px)] opacity-80"
      />
      <div className="flex flex-col items-center gap-4 px-6 py-8">
        <p className="m-0 inline-flex items-center gap-2 rounded-full bg-hazard/10 px-4 py-1 text-xs font-black uppercase tracking-[0.25em] text-hazard ring-1 ring-hazard/40">
          <span className="h-2 w-2 rounded-full bg-hazard shadow-[0_0_8px_rgba(246,201,69,0.9)]" aria-hidden="true" />
          {replayAvailable ? 'Replay saved' : 'Race over'}
        </p>
        <h2
          id="game-stopped-title"
          className="game-title-shine m-0 bg-clip-text text-4xl font-black uppercase tracking-[0.06em] text-transparent drop-shadow-[0_4px_0_rgba(0,0,0,0.6)]"
        >
          {replayAvailable ? 'Replay available' : 'Battle stopped'}
        </h2>
        <p id="game-stopped-description" className="m-0 text-text-muted">
          {description ?? 'Not enough pilots are left to race. A battle needs at least 2 players.'}
        </p>
        {error && (
          <p role="alert" className="m-0 text-sm text-hazard">
            {error}
          </p>
        )}
        <div className="flex w-full max-w-sm flex-col gap-3 sm:flex-row">
          {canReplay && (
            <Button
              className="flex-1 border-hazard bg-hazard text-text-dark hover:bg-[#ffda63] focus-visible:bg-[#ffda63]"
              disabled={busy}
              onClick={onWatchReplay}
            >
              Watch replay
            </Button>
          )}
          <Button className="flex-1" variant={canReplay ? 'secondary' : 'primary'} disabled={busy} onClick={onLeave}>
            Back to Menu
          </Button>
        </div>
        {error && onLeaveAnyway && (
          <Button variant="secondary" disabled={busy} onClick={onLeaveAnyway}>
            Return to menu anyway
          </Button>
        )}
      </div>
    </dialog>
  );
}
