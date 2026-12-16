import { useEffect, useState } from 'react';
import { Button } from '../../../foundation/components/button/Button';
import { formatPauseCountdown, formatScheduledResume, getRemainingPauseSeconds } from '../../../utils/pauseTime';

export interface OngoingGameSummary {
  gameId: string;
  roomCode: string;
  paused?: boolean;
  pauseEndsAtEpochMs?: number | null;
  training?: boolean;
}

interface OngoingGamesSectionProps {
  games: OngoingGameSummary[];
  onRejoin: (gameId: string) => void;
  onQuit?: (gameId: string) => void;
}

export function OngoingGamesSection({ games, onRejoin, onQuit }: OngoingGamesSectionProps) {
  const hasTimedPause = games.some((game) => game.paused && Boolean(game.pauseEndsAtEpochMs));
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!hasTimedPause) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasTimedPause]);

  if (games.length === 0) return null;

  const hasAnyPaused = games.some((game) => game.paused);

  return (
    <section aria-label="Ongoing games" className="flex flex-col gap-2.5">
      {games.length > 1 && (
        <p className="m-0 text-[10px] font-black uppercase tracking-[0.22em] text-amber-300/90">
          Your ongoing games ({games.length})
        </p>
      )}
      <div className="flex max-h-60 flex-col gap-2 overflow-y-auto pr-0.5">
        {games.map((game) => {
          const isPaused = Boolean(game.paused);
          const remainingSeconds = isPaused ? getRemainingPauseSeconds(game.pauseEndsAtEpochMs, now, 0) : 0;
          const scheduledLabel = isPaused ? formatScheduledResume(game.pauseEndsAtEpochMs) : '';
          const urgent = isPaused && Boolean(game.pauseEndsAtEpochMs) && remainingSeconds <= 60;

          if (!isPaused) {
            return (
              <div key={game.gameId} className="flex gap-2">
                <Button className="flex-1" onClick={() => onRejoin(game.gameId)} size="large">
                  {game.roomCode ? `Rejoin Ongoing Game (${game.roomCode})` : 'Rejoin Ongoing Game'}
                </Button>
                {onQuit && (
                  <Button
                    aria-label={games.length > 1 ? `Quit ${game.roomCode}` : 'Quit'}
                    onClick={() => onQuit(game.gameId)}
                    size="large"
                    variant="secondary"
                  >
                    Quit
                  </Button>
                )}
              </div>
            );
          }

          return (
            <article
              key={game.gameId}
              aria-label={`Paused game ${game.roomCode}`}
              className="flex flex-col gap-2.5 rounded-xl border border-amber-400/35 bg-amber-400/[0.06] p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-[0.18em] text-amber-300 ring-1 ring-amber-400/40">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-300" aria-hidden="true" />
                    Paused
                  </span>
                  <span className="text-xs font-bold text-slate-200">
                    {game.training ? 'Training' : 'Battle'} · {game.roomCode}
                  </span>
                </div>
                {game.pauseEndsAtEpochMs && (
                  <output
                    aria-label={`Resume countdown for ${game.roomCode}`}
                    className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
                      urgent ? 'bg-orange-500/20 text-orange-300 ring-1 ring-orange-400/50' : 'bg-slate-950/80 text-cyan-300'
                    }`}
                  >
                    {remainingSeconds > 0
                      ? `${scheduledLabel ? `${scheduledLabel} · ` : ''}${formatPauseCountdown(remainingSeconds)}`
                      : 'Resuming now'}
                  </output>
                )}
              </div>
              <div className="flex gap-2">
                <Button className="flex-1" onClick={() => onRejoin(game.gameId)} size="small">
                  {`Rejoin Paused Game (${game.roomCode})`}
                </Button>
                {onQuit && (
                  <Button
                    aria-label={games.length > 1 ? `Quit ${game.roomCode}` : 'Quit'}
                    onClick={() => onQuit(game.gameId)}
                    size="small"
                    variant="secondary"
                  >
                    Quit
                  </Button>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {hasAnyPaused && (
        <p className="m-0 text-xs text-slate-400">
          You can host, join, or train in another game while paused — rejoin before the timer ends.
        </p>
      )}
    </section>
  );
}
