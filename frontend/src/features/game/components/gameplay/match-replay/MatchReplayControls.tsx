import { cn } from '../../../../../utils/cn';
import { Button } from '../../../../../foundation/components/button/Button';
import type { JoinedRoom } from '../../../api/roomApi';
import type { MatchReplayFrame } from '../../../hooks/useMatchReplay';

interface MatchReplayControlsProps {
  frame: MatchReplayFrame;
  frameIndex: number;
  frameCount: number;
  playing: boolean;
  speed: number;
  players: JoinedRoom['players'];
  onTogglePlaying: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeek: (index: number) => void;
  onSpeedChange: (speed: number) => void;
  onExit: () => void;
}

const PHASE_LABELS = {
  CARD: 'Robot cards',
  EXPRESS_BELT: 'Express belts',
  BELT: 'Conveyor belts',
  PUSH_PANEL: 'Push panels',
  GEAR: 'Gears and checkpoints',
  BOARD_LASER: 'Board lasers',
  ROBOT_LASER: 'Robot Lasers',
} as const;

function PlayerIcon({ direction }: { direction: 'previous' | 'next' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4 fill-none stroke-current" strokeWidth="1.8">
      {direction === 'previous' ? <path d="m12.5 4.5-5 5.5 5 5.5" /> : <path d="m7.5 4.5 5 5.5-5 5.5" />}
    </svg>
  );
}

function PlaybackIcon({ playing }: { playing: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4 fill-current">
      {playing ? <path d="M5.5 4h3v12h-3zm6 0h3v12h-3z" /> : <path d="m6 3.8 9.5 6.2L6 16.2z" />}
    </svg>
  );
}

export function MatchReplayControls(props: MatchReplayControlsProps) {
  const {
    frame,
    frameIndex,
    frameCount,
    playing,
    speed,
    players,
    onTogglePlaying,
    onPrevious,
    onNext,
    onSeek,
    onSpeedChange,
    onExit,
  } = props;
  const checkpoint = frame.checkpointEvents[0];
  const checkpointPlayer = checkpoint && players.find((player) => player.playerId === checkpoint.playerId)?.playerName;
  const phase = frame.phase ? PHASE_LABELS[frame.phase] : 'Round start';

  return (
    <footer
      aria-label="Match replay controls"
      className="relative z-10 grid min-h-0 min-w-0 gap-3 border-t border-hazard/25 bg-[#0d1218] px-4 py-3 shadow-[0_-16px_40px_rgba(0,0,0,0.55)] lg:grid-cols-[minmax(220px,0.7fr)_minmax(360px,1.3fr)_auto] lg:items-center"
    >
      <section aria-live="polite" className="min-w-0">
        <div className="flex items-baseline gap-2">
          <h2 className="m-0 text-base font-black uppercase tracking-[0.08em] text-text-light">Match replay</h2>
          <span className="text-sm font-bold tabular-nums text-hazard">Round {frame.round}</span>
        </div>
        <p className="m-0 mt-1 truncate text-sm text-text-muted">
          {frame.registerNumber ? `Register ${frame.registerNumber} · ${phase}` : phase}
        </p>
        {checkpoint && (
          <p className="replay-event-enter m-0 mt-1 text-sm font-bold text-hazard">
            {checkpointPlayer ?? 'Robot'} reached checkpoint {checkpoint.checkpointNumber}
          </p>
        )}
      </section>

      <section className="grid min-w-0 grid-cols-[auto_auto_auto_minmax(96px,1fr)] items-center gap-2">
        <Button
          size="small"
          variant="secondary"
          aria-label="Previous replay step"
          disabled={frameIndex === 0}
          onClick={onPrevious}
        >
          <PlayerIcon direction="previous" />
        </Button>
        <Button
          size="small"
          aria-label={playing ? 'Pause replay' : 'Play replay'}
          aria-pressed={playing}
          onClick={onTogglePlaying}
          className="flex items-center justify-center gap-2 border-hazard bg-hazard text-text-dark hover:bg-[#ffda63] focus-visible:bg-[#ffda63]"
        >
          <PlaybackIcon playing={playing} />
          <span className="hidden sm:inline">{playing ? 'Pause' : 'Play'}</span>
        </Button>
        <Button
          size="small"
          variant="secondary"
          aria-label="Next replay step"
          disabled={frameIndex >= frameCount - 1}
          onClick={onNext}
        >
          <PlayerIcon direction="next" />
        </Button>
        <label className="grid min-w-0 gap-1 text-xs font-medium text-text-muted">
          <span className="sr-only">Replay position</span>
          <input
            className="replay-range w-full cursor-pointer accent-hazard"
            type="range"
            min={0}
            max={Math.max(0, frameCount - 1)}
            value={frameIndex}
            onChange={(event) => onSeek(Number(event.target.value))}
          />
          <span className="text-right tabular-nums">
            Step {frameIndex + 1} of {frameCount}
          </span>
        </label>
      </section>

      <section className="flex items-center justify-between gap-2 lg:justify-end">
        <div className="flex items-center gap-1" aria-label="Replay speed">
          {[0.5, 1, 2].map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={speed === value}
              onClick={() => onSpeedChange(value)}
              className={cn(
                'min-h-9 rounded px-2.5 text-xs font-bold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard',
                speed === value ? 'bg-white/15 text-text-light' : 'text-text-muted hover:bg-white/[0.06] hover:text-text-light',
              )}
            >
              {value}×
            </button>
          ))}
        </div>
        <Button size="small" variant="secondary" onClick={onExit}>
          Exit replay
        </Button>
      </section>
    </footer>
  );
}
