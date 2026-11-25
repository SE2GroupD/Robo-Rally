import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AVATAR_MAP } from '../../../data/avatars';
import { playerLabel } from '../../../data/playerLabel';
import { cn } from '../../../../../utils/cn';
import type { RaceStanding } from '../../../types/MatchResults';

/** How far a player is with programming this round: filled registers out of 5, and whether they submitted. */
export interface RegisterProgress {
  filled: number;
  submitted: boolean;
}

const REGISTER_COUNT = 5;

interface RacePlayerWidgetProps {
  player: RaceStanding;
  totalCheckpoints: number;
  isCurrentPlayer: boolean;
  ready: boolean;
  /** Given while the players are programming; only the number of filled registers, never which cards. */
  registerProgress?: RegisterProgress;
}

export function RacePlayerWidget({ player, totalCheckpoints, isCurrentPlayer, ready, registerProgress }: RacePlayerWidgetProps) {
  const tooltipId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const name = playerLabel(player);
  // Checkpoints count only in order, so the next one is always the one after those completed.
  const next = player.completedCheckpoints < totalCheckpoints ? player.completedCheckpoints + 1 : undefined;
  const progressLabel = registerProgress
    ? `${registerProgress.filled} of ${REGISTER_COUNT} registers filled, ${registerProgress.submitted ? 'submitted' : 'not submitted'}`
    : ready
      ? 'Ready'
      : 'Not ready';
  const label = `${name}${isCurrentPlayer ? ' (You)' : ''}, place ${player.rank}, ${player.completedCheckpoints} of ${totalCheckpoints} checkpoints completed${next ? `, next checkpoint ${next}` : ''}, ${progressLabel}`;
  const image = player.avatarId === null ? undefined : AVATAR_MAP[player.avatarId];

  function show() {
    clearTimeout(hideTimer.current);
    const bounds = trigger.current!.getBoundingClientRect();
    setPosition({ left: Math.max(8, Math.min(bounds.left, window.innerWidth - 248)), top: bounds.bottom + 8 });
  }

  function hideSoon() {
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setPosition(null), 150);
  }

  useEffect(() => {
    if (!position) return;
    const dismiss = () => setPosition(null);
    const reposition = () => {
      if (document.activeElement === trigger.current) {
        const bounds = trigger.current!.getBoundingClientRect();
        setPosition({ left: Math.max(8, Math.min(bounds.left, window.innerWidth - 248)), top: bounds.bottom + 8 });
      } else dismiss();
    };
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [position]);

  useEffect(() => () => clearTimeout(hideTimer.current), []);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-describedby={position ? tooltipId : undefined}
        onMouseEnter={show}
        onMouseLeave={() => {
          if (document.activeElement !== trigger.current) hideSoon();
        }}
        onFocus={show}
        onBlur={hideSoon}
        onClick={show}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            clearTimeout(hideTimer.current);
            setPosition(null);
          }
        }}
        className={cn(
          'relative grid h-full w-full min-w-0 cursor-pointer grid-cols-[40px_minmax(0,1fr)] grid-rows-[1fr_auto] items-center gap-x-2.5 gap-y-1.5 rounded-xl border bg-slate-900/70 px-3 py-2.5 text-left text-sm text-white',
          'shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_8px_20px_rgba(0,0,0,0.35)] transition-[translate,box-shadow,border-color] duration-200 hover:-translate-y-0.5 motion-reduce:transition-none',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard',
          isCurrentPlayer
            ? 'border-hazard shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_0_18px_rgba(246,201,69,0.18)]'
            : 'border-white/5 hover:border-white/15',
        )}
      >
        <span className="relative shrink-0">
          <span
            className={cn(
              'flex h-10 w-10 items-center justify-center rounded-full bg-radial from-slate-600/60 to-slate-950 ring-1',
              ready
                ? 'ring-emerald-400/70 shadow-[0_0_12px_rgba(52,211,153,0.45)]'
                : isCurrentPlayer
                  ? 'game-portrait-glow ring-hazard/70'
                  : 'ring-white/10',
            )}
          >
            {image ? (
              <img src={image} alt="" className="h-8 w-8 object-contain drop-shadow-[0_2px_2px_rgba(0,0,0,0.6)]" />
            ) : (
              <span aria-hidden="true" className="text-metal">
                ?
              </span>
            )}
          </span>
          {/* Places only mean something once someone has reached a checkpoint. */}
          {player.completedCheckpoints > 0 && (
            <span
              aria-hidden="true"
              className={cn(
                'absolute -left-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-black leading-none ring-1 ring-slate-950',
                player.rank === 1 ? 'bg-hazard text-text-dark' : 'bg-slate-700 text-metal-light',
              )}
            >
              {player.rank}
            </span>
          )}
          {ready && (
            <span
              title="Ready"
              aria-hidden="true"
              className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-slate-950 ring-2 ring-slate-950"
            >
              ✓
            </span>
          )}
        </span>
        {isCurrentPlayer && (
          <span
            aria-hidden="true"
            className="absolute -top-2 right-3 rounded-full bg-hazard px-1.5 text-[9px] font-black leading-4 tracking-wider text-text-dark shadow-[0_0_8px_rgba(246,201,69,0.6)]"
          >
            YOU
          </span>
        )}
        <span aria-hidden="true" className="min-w-0 flex-1">
          {player.robotName && (
            <span className="block truncate font-mono font-black tracking-wide text-hazard">{player.robotName}</span>
          )}
          <span className={player.robotName ? 'block truncate text-xs text-metal-light' : 'block truncate font-bold'}>
            {player.playerName}
          </span>
          {registerProgress ? (
            <>
              <span className="mt-0.5 flex items-center gap-1.5">
                <span data-testid="register-pips" className="flex gap-0.5">
                  {Array.from({ length: REGISTER_COUNT }, (_, index) => (
                    <span
                      key={index}
                      className={cn(
                        'h-1.5 w-2 rounded-sm',
                        index < registerProgress.filled
                          ? registerProgress.submitted
                            ? 'bg-emerald-400'
                            : 'bg-hazard'
                          : 'bg-white/15',
                      )}
                    />
                  ))}
                </span>
                <span className="text-[11px] font-black tabular-nums text-white">
                  {registerProgress.filled} / {REGISTER_COUNT}
                </span>
              </span>
              <span
                className={cn(
                  'block truncate text-[9px] font-bold uppercase tracking-wide',
                  registerProgress.submitted ? 'text-emerald-300' : 'text-amber-200/80',
                )}
              >
                {registerProgress.submitted ? 'Submitted' : 'Programming'}
              </span>
            </>
          ) : (
            <span
              className={cn(
                'mt-0.5 block truncate text-[9px] font-bold uppercase tracking-wide',
                ready ? 'text-emerald-300' : 'text-amber-200/80',
              )}
            >
              {ready ? 'Ready' : 'Choosing cards'}
            </span>
          )}
        </span>
        <span
          aria-hidden="true"
          className="col-span-2 flex min-w-0 items-center gap-2 text-[10px] uppercase tracking-wider text-text-muted"
        >
          {next ? (
            <span className="shrink-0">
              Next{' '}
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-sm bg-hazard px-1 font-black text-text-dark">
                {next}
              </span>
            </span>
          ) : (
            <span className="shrink-0 font-bold text-hazard">All reached</span>
          )}
          {/* One segment per checkpoint, lit as the robot reaches it. */}
          <span className="flex min-w-0 flex-1 gap-0.5">
            {Array.from({ length: totalCheckpoints }, (_, index) => (
              <span
                key={index}
                className={cn(
                  'h-1.5 flex-1 rounded-full',
                  index < player.completedCheckpoints ? 'bg-hazard shadow-[0_0_6px_rgba(246,201,69,0.6)]' : 'bg-white/10',
                )}
              />
            ))}
          </span>
          <span className="shrink-0 text-xs font-bold tabular-nums text-white">
            {player.completedCheckpoints}/{totalCheckpoints}
          </span>
        </span>
      </button>
      {position &&
        createPortal(
          // Keep the tooltip hoverable while the pointer moves off its trigger.
          // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
          <div
            id={tooltipId}
            role="tooltip"
            onMouseEnter={() => clearTimeout(hideTimer.current)}
            onMouseLeave={hideSoon}
            className="lobby-fade-in fixed z-50 w-60 max-w-[calc(100vw-1rem)] rounded-xl bg-slate-950/95 p-3 text-sm text-white ring-1 ring-white/10 shadow-[0_12px_30px_rgba(0,0,0,0.6)] backdrop-blur-sm"
            style={{ left: position.left, top: position.top }}
          >
            <p className="m-0 break-words font-bold">
              {name}
              {isCurrentPlayer ? ' · You' : ''}
            </p>
            <p className="m-0 mt-1 text-xs text-text-muted">
              Place {player.rank} · {player.completedCheckpoints}/{totalCheckpoints} checkpoints ·{' '}
              {registerProgress
                ? `${registerProgress.filled}/${REGISTER_COUNT} registers · ${registerProgress.submitted ? 'Submitted' : 'Programming'}`
                : ready
                  ? 'Ready'
                  : 'Not ready'}
            </p>
          </div>,
          document.body,
        )}
    </>
  );
}
