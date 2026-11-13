import { useEffect, useRef, type RefObject } from 'react';
import { Button } from '../../../../../foundation/components/button/Button';
import type { MatchResults } from '../../../types/MatchResults';
import { RacePodium } from './RacePodium';
import { RaceStandings } from './RaceStandings';
import { playSound } from '../../../hooks/useSound';

interface MatchResultsDialogProps {
  results: MatchResults;
  currentPlayerId: string;
  open: boolean;
  busy: boolean;
  error: string;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
  onDismiss: () => void;
  onWatchReplay: () => void;
  onLeave: () => void;
}

export function MatchResultsDialog({
  results,
  currentPlayerId,
  open,
  busy,
  error,
  returnFocusRef,
  onDismiss,
  onWatchReplay,
  onLeave,
}: MatchResultsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !open) return;
    const returnFocus = returnFocusRef.current;
    dialog.showModal();
    playSound('victory');
    titleRef.current?.focus({ preventScroll: true });
    dialog.scrollTop = 0;
    return () => {
      dialog.close();
      returnFocus?.focus();
    };
  }, [open, returnFocusRef]);

  const winner = results.standings.find((entry) => entry.playerId === results.winnerId);
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="race-results-title"
      aria-describedby="race-results-description"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onDismiss();
      }}
      className="match-results-dialog game-no-scrollbar m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-4xl overflow-y-auto rounded-2xl bg-linear-to-b from-slate-900 to-slate-950 p-0 text-text-light ring-1 ring-hazard/30 shadow-[0_0_90px_rgba(246,201,69,0.18),0_30px_80px_rgba(0,0,0,0.85)] backdrop:bg-black/80 backdrop:backdrop-blur-md"
    >
      {/* Hazard tape across the top, as on the game header. */}
      <div
        aria-hidden="true"
        className="game-tape-march h-1.5 bg-[repeating-linear-gradient(135deg,var(--color-hazard)_0_10px,var(--color-text-dark)_10px_20px)] opacity-80"
      />
      <div className="p-4 sm:p-6">
        <header className="mb-4 text-center">
          <p className="m-0 inline-flex items-center gap-2 rounded-full bg-hazard/10 px-4 py-1 text-xs font-black uppercase tracking-[0.25em] text-hazard ring-1 ring-hazard/40">
            <span className="h-2 w-2 rounded-full bg-hazard shadow-[0_0_8px_rgba(246,201,69,0.9)]" aria-hidden="true" />
            Race complete · Round {results.round}
          </p>
          <h2
            ref={titleRef}
            tabIndex={-1}
            id="race-results-title"
            className="game-title-shine m-0 mt-3 break-words bg-clip-text text-4xl font-black uppercase tracking-[0.06em] text-transparent outline-none drop-shadow-[0_4px_0_rgba(0,0,0,0.6)] sm:text-6xl"
          >
            {results.winnerId === currentPlayerId ? 'You won!' : `${winner?.playerName ?? 'Unknown player'} wins!`}
          </h2>
          <p id="race-results-description" className="m-0 mt-1 break-words text-sm text-text-muted">
            {results.courseName} · Final positions at the finish
          </p>
        </header>
        <RacePodium results={results} currentPlayerId={currentPlayerId} />
        <RaceStandings results={results} currentPlayerId={currentPlayerId} />
        {error && (
          <p role="alert" className="mb-0 mt-4 text-sm text-hazard">
            {error}
          </p>
        )}
        <footer className="mt-4 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button variant="secondary" disabled={busy} onClick={onDismiss}>
            View board
          </Button>
          <Button
            disabled={busy}
            onClick={() => {
              onDismiss();
              onWatchReplay();
            }}
            className="border-hazard bg-hazard text-text-dark hover:bg-[#ffda63] focus-visible:bg-[#ffda63] active:border-hazard active:bg-[#d8aa25]"
          >
            Watch replay
          </Button>
          <Button
            disabled={busy}
            onClick={onLeave}
            className="border-robot-orange bg-robot-orange uppercase tracking-[0.15em] text-text-light shadow-[0_0_22px_rgba(231,111,40,0.45)] hover:bg-[#f2833f] focus-visible:bg-[#f2833f] active:border-robot-orange active:bg-[#c95d1f] disabled:border-white/10 disabled:bg-white/[0.04] disabled:text-text-muted sm:min-w-48"
          >
            {busy ? 'Leaving…' : 'Back to menu'}
          </Button>
        </footer>
      </div>
    </dialog>
  );
}
