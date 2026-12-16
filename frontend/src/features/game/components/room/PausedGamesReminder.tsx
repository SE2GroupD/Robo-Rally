import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../../foundation/components/button/Button';
import { formatPauseCountdown, formatScheduledResume, getRemainingPauseSeconds } from '../../../../utils/pauseTime';
import type { JoinedRoom } from '../../api/roomApi';

interface PausedGamesReminderProps {
  pausedRooms: readonly JoinedRoom[];
  onRejoin: (gameId: string) => void;
  onRefresh?: () => void;
}

/**
 * Compact banner shown inside another game or lobby when the player has one or more
 * paused matches waiting, so they can track the scheduled resume time and jump back on time.
 */
export function PausedGamesReminder({ pausedRooms, onRejoin, onRefresh }: PausedGamesReminderProps) {
  const [now, setNow] = useState(() => Date.now());
  const [hidden, setHidden] = useState(false);
  const elapsedRefreshSent = useRef<string | null>(null);

  useEffect(() => {
    if (pausedRooms.length === 0) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [pausedRooms.length]);

  const soonest = pausedRooms[0];
  const remainingSeconds = soonest ? getRemainingPauseSeconds(soonest.pauseEndsAtEpochMs, now, 0) : 0;

  // Refresh active rooms shortly after a paused game's resume deadline passes so expired/resumed state stays accurate.
  useEffect(() => {
    if (!soonest?.pauseEndsAtEpochMs || !onRefresh) return;
    const key = `${soonest.gameId}:${soonest.pauseEndsAtEpochMs}`;
    if (now >= soonest.pauseEndsAtEpochMs + 2500 && elapsedRefreshSent.current !== key) {
      elapsedRefreshSent.current = key;
      onRefresh();
    }
  }, [now, soonest?.gameId, soonest?.pauseEndsAtEpochMs, onRefresh]);

  if (!soonest || hidden) return null;

  const extraCount = pausedRooms.length - 1;
  const scheduledLabel = formatScheduledResume(soonest.pauseEndsAtEpochMs);
  const urgent = Boolean(soonest.pauseEndsAtEpochMs) && remainingSeconds <= 60;

  return (
    <aside
      aria-label="Paused match reminder"
      className={`pointer-events-auto relative z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-2 text-xs text-text-light ring-1 backdrop-blur-md ${
        urgent ? 'bg-amber-950/90 ring-amber-400/70 shadow-[0_0_24px_rgba(245,158,11,0.22)]' : 'bg-slate-900/90 ring-hazard/40'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <span className={`inline-block h-2 w-2 rounded-full bg-hazard ${urgent ? 'animate-ping' : ''}`} aria-hidden="true" />
        <span className="font-bold text-white">Paused match ({soonest.roomCode})</span>
        {soonest.pauseEndsAtEpochMs && (
          <output
            aria-label="Paused match countdown"
            className="rounded bg-slate-950/80 px-2 py-0.5 font-mono font-bold text-hazard"
          >
            {remainingSeconds > 0
              ? `Resumes ${scheduledLabel ? `at ${scheduledLabel} · ` : 'in '}${formatPauseCountdown(remainingSeconds)}`
              : 'Resuming now'}
          </output>
        )}
        {extraCount > 0 && <span className="text-text-muted">+{extraCount} more paused</span>}
      </div>
      <div className="flex items-center gap-2">
        <Button size="small" onClick={() => onRejoin(soonest.gameId)}>
          Rejoin {soonest.roomCode}
        </Button>
        <button
          type="button"
          aria-label="Hide paused match reminder"
          title="Hide reminder"
          onClick={() => setHidden(true)}
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-base leading-none text-text-muted transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard"
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
    </aside>
  );
}
