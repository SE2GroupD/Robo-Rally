import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../../foundation/components/button/Button';
import { formatPauseCountdown, formatScheduledResume, getRemainingPauseSeconds } from '../../../../utils/pauseTime';
import type { JoinedRoom } from '../../api/roomApi';
import { CARD_LABELS } from '../../data/cardLabels';
import type { PauseStateDto, PendingChoiceDto } from '../../types/GameStateDto';

interface GamePausePanelProps {
  pauseState?: PauseStateDto | null;
  players: JoinedRoom['players'];
  disconnectedPlayerIds?: readonly string[];
  pendingChoices?: readonly PendingChoiceDto[];
  currentPlayerId: string;
  isHost: boolean;
  requestingPause: boolean;
  /** True once the approved pause takes effect and local activation playback has finished. */
  isGamePaused: boolean;
  onRequestPause: (resumeAtEpochMs: number) => void;
  onCancelRequest: () => void;
  onVote: (approve: boolean) => void;
  onResumeReady: () => void;
  onProlong: (newResumeAtEpochMs: number) => void;
  onResumeEarly: () => void;
  onLeaveToMenu?: () => void;
}

function toDateTimeInputValue(epochMs: number): string {
  const date = new Date(epochMs);
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

function parseDateTimeInputToFutureEpochMs(dateTimeValue: string, minEpochMs: number): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(dateTimeValue);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hours = Number(match[4]);
  const minutes = Number(match[5]);
  const candidate = new Date(year, month, day, hours, minutes, 0, 0);
  const epochMs = candidate.getTime();
  if (Number.isNaN(epochMs) || epochMs <= minEpochMs) return null;
  return epochMs;
}

function useClockNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [active]);

  return now;
}

export function GamePausePanel({
  pauseState,
  players,
  disconnectedPlayerIds = [],
  pendingChoices = [],
  currentPlayerId,
  isHost,
  requestingPause,
  isGamePaused,
  onRequestPause,
  onCancelRequest,
  onVote,
  onResumeReady,
  onProlong,
  onResumeEarly,
  onLeaveToMenu,
}: GamePausePanelProps) {
  const pauseDialogRef = useRef<HTMLDialogElement>(null);
  const requestDialogRef = useRef<HTMLDialogElement>(null);
  const [resumeDateTimeInput, setResumeDateTimeInput] = useState(() => toDateTimeInputValue(Date.now() + 5 * 60_000));
  const [prolongDateTimeInput, setProlongDateTimeInput] = useState(() => toDateTimeInputValue(Date.now() + 10 * 60_000));
  const [requestTimeError, setRequestTimeError] = useState('');
  const [prolongTimeError, setProlongTimeError] = useState('');

  const now = useClockNow(Boolean(requestingPause || pauseState?.voteEndsAtEpochMs || pauseState?.pauseEndsAtEpochMs));
  const voteSecondsLeft = getRemainingPauseSeconds(pauseState?.voteEndsAtEpochMs, now, 15);
  const pauseSecondsLeft = getRemainingPauseSeconds(pauseState?.pauseEndsAtEpochMs, now, 120);

  useEffect(() => {
    const dialog = pauseDialogRef.current;
    if (!dialog) return;
    if (isGamePaused && !dialog.open) {
      dialog.showModal();
    } else if (!isGamePaused && dialog.open) {
      dialog.close();
    }
  }, [isGamePaused]);

  useEffect(() => {
    const dialog = requestDialogRef.current;
    if (!dialog) return;
    if (requestingPause && !dialog.open) {
      dialog.showModal();
    } else if (!requestingPause && dialog.open) {
      dialog.close();
    }
  }, [requestingPause]);

  const connectedPlayers = players.filter((player) => !disconnectedPlayerIds.includes(player.playerId));
  const activeConnected = connectedPlayers.length > 0 ? connectedPlayers : players;
  const requesterName = pauseState
    ? (players.find((player) => player.playerId === pauseState.requestedByPlayerId)?.playerName ?? pauseState.requestedByPlayerId)
    : '';

  const yesVotes = pauseState ? activeConnected.filter((player) => pauseState.votes[player.playerId] === true).length : 0;
  const noVotes = pauseState ? activeConnected.filter((player) => pauseState.votes[player.playerId] === false).length : 0;
  const myVote = pauseState?.votes[currentPlayerId];
  const isReadyToResume = Boolean(pauseState?.resumeReadyPlayerIds.includes(currentPlayerId));
  const readyPlayers = pauseState ? players.filter((player) => pauseState.resumeReadyPlayerIds.includes(player.playerId)) : [];

  // Host can start early if enough players have rejoined/marked ready (2+ in multiplayer, 1 in solo).
  const presentForEarlyResume = new Set<string>([currentPlayerId]);
  if (disconnectedPlayerIds.length > 0) {
    for (const player of connectedPlayers) {
      presentForEarlyResume.add(player.playerId);
    }
  } else {
    for (const player of readyPlayers) {
      presentForEarlyResume.add(player.playerId);
    }
  }
  const minRequiredPlayers = players.length <= 1 ? 1 : 2;
  const canResumeEarly = isHost && presentForEarlyResume.size >= minRequiredPlayers;
  const absentCountForEarlyResume = players.length - presentForEarlyResume.size;

  const submitCustomRequestTime = () => {
    const target = parseDateTimeInputToFutureEpochMs(resumeDateTimeInput, Date.now());
    if (!target) {
      setRequestTimeError('Choose a future date and time.');
      return;
    }
    setRequestTimeError('');
    onRequestPause(target);
  };

  const submitCustomProlongTime = () => {
    const base = Math.max(Date.now(), pauseState?.pauseEndsAtEpochMs ?? Date.now());
    const target = parseDateTimeInputToFutureEpochMs(prolongDateTimeInput, base);
    if (!target) {
      setProlongTimeError('Choose a date and time later than the current resume time.');
      return;
    }
    setProlongTimeError('');
    onProlong(target);
  };

  const prolongByMinutes = (minutes: number) => {
    const base = Math.max(Date.now(), pauseState?.pauseEndsAtEpochMs ?? Date.now());
    setProlongTimeError('');
    onProlong(base + minutes * 60_000);
  };

  const scheduledResumeLabel = formatScheduledResume(pauseState?.pauseEndsAtEpochMs ?? pauseState?.requestedResumeAtEpochMs);
  const minScheduleInput = toDateTimeInputValue(now + 60_000);
  const minProlongInput = toDateTimeInputValue(Math.max(now, pauseState?.pauseEndsAtEpochMs ?? now) + 60_000);
  const pausedChoice = pendingChoices[0];
  const pausedChoicePlayer = pausedChoice
    ? (players.find((player) => player.playerId === pausedChoice.playerId)?.playerName ?? pausedChoice.playerId)
    : '';
  const pausedChoiceLabel = pausedChoice
    ? pausedChoice.kind === 'REBOOT_DIRECTION'
      ? 'Reboot facing'
      : pausedChoice.card
        ? CARD_LABELS[pausedChoice.card]
        : 'special card'
    : '';

  return (
    <>
      {requestingPause && (
        <dialog
          ref={requestDialogRef}
          aria-labelledby="request-pause-title"
          onCancel={(event) => {
            event.preventDefault();
            setRequestTimeError('');
            onCancelRequest();
          }}
          className="match-results-dialog m-auto w-[calc(100%-2rem)] max-w-md overflow-clip rounded-2xl bg-linear-to-b from-slate-900 to-slate-950 p-0 text-center text-text-light ring-1 ring-hazard/40 shadow-[0_0_90px_rgba(246,201,69,0.18),0_30px_80px_rgba(0,0,0,0.9)] backdrop:bg-black/75 backdrop:backdrop-blur-sm"
        >
          <div className="flex flex-col items-center gap-4 px-6 py-6">
            <h2 id="request-pause-title" className="m-0 text-2xl font-black uppercase tracking-wider text-hazard">
              Schedule Pause
            </h2>
            <p className="m-0 text-sm text-text-muted">
              Choose the date and time when the game should resume, then start a 15-second pause vote.
            </p>
            <div className="grid w-full grid-cols-4 gap-2">
              {[2, 5, 10, 15].map((mins) => (
                <Button
                  key={mins}
                  size="small"
                  variant="secondary"
                  onClick={() => {
                    setRequestTimeError('');
                    onRequestPause(Date.now() + mins * 60_000);
                  }}
                >
                  +{mins} min
                </Button>
              ))}
            </div>
            <label className="flex w-full flex-col items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-metal-light">
              <span>Resume date &amp; time</span>
              <input
                type="datetime-local"
                aria-label="Resume date and time"
                min={minScheduleInput}
                value={resumeDateTimeInput}
                onChange={(event) => {
                  setResumeDateTimeInput(event.target.value);
                  setRequestTimeError('');
                }}
                className="w-full rounded-lg border border-white/20 bg-slate-950 px-3 py-2 font-mono text-sm text-white [color-scheme:dark] focus:border-hazard focus:outline-none"
              />
            </label>
            {requestTimeError && (
              <p role="alert" className="m-0 text-xs font-semibold text-robot-orange">
                {requestTimeError}
              </p>
            )}
            <div className="flex w-full gap-2">
              <Button className="flex-1" onClick={submitCustomRequestTime}>
                Start Pause Vote
              </Button>
              <Button
                className="flex-1"
                variant="secondary"
                onClick={() => {
                  setRequestTimeError('');
                  onCancelRequest();
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        </dialog>
      )}

      {(pauseState?.status === 'OPEN' || pauseState?.status === 'PENDING_ACTIVATION' || pauseState?.status === 'FAILED') && (
        <div className="pointer-events-none absolute inset-x-4 top-[84px] z-30 flex justify-center pl-[184px] xl:pl-[248px]">
          {pauseState.status === 'OPEN' && (
            <section
              aria-label="Pause vote"
              className="pointer-events-auto flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900/95 px-4 py-2.5 text-sm text-text-light ring-1 ring-hazard/50 shadow-lg backdrop-blur-md"
            >
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-hazard" aria-hidden="true" />
                <span className="font-bold text-white">{requesterName} requested a pause</span>
                {scheduledResumeLabel && (
                  <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-semibold text-cyan-300">
                    Resume at {scheduledResumeLabel}
                  </span>
                )}
                <output
                  aria-label="Pause vote timer"
                  className="rounded-full bg-slate-800 px-2.5 py-0.5 font-mono text-xs font-bold text-hazard"
                >
                  {voteSecondsLeft}s
                </output>
                <span className="text-xs text-text-muted">
                  Yes: {yesVotes} · No: {noVotes} (need more than half of {activeConnected.length})
                </span>
              </div>
              <div className="flex items-center gap-2">
                {myVote === undefined ? (
                  <>
                    <Button size="small" onClick={() => onVote(true)}>
                      Vote Yes
                    </Button>
                    <Button size="small" variant="secondary" onClick={() => onVote(false)}>
                      Vote No
                    </Button>
                  </>
                ) : (
                  <output className="text-xs font-bold text-hazard">{myVote ? 'You voted Yes' : 'You voted No'}</output>
                )}
              </div>
            </section>
          )}

          {pauseState.status === 'PENDING_ACTIVATION' && (
            <output className="pointer-events-auto block rounded-xl bg-slate-900/95 px-4 py-2 text-sm text-hazard ring-1 ring-hazard/50 shadow-lg backdrop-blur-md">
              Pause approved. The game will pause after activation finishes.
            </output>
          )}

          {pauseState.status === 'FAILED' && (
            <output
              aria-label="Pause vote result"
              className="pointer-events-auto flex items-center justify-between gap-3 rounded-xl bg-slate-900/95 px-4 py-2 text-xs font-bold text-robot-orange ring-1 ring-robot-orange/40 shadow-lg backdrop-blur-md"
            >
              <span>
                Pause vote failed (Yes: {yesVotes} · No: {noVotes})
              </span>
            </output>
          )}
        </div>
      )}

      {isGamePaused && pauseState && (
        <dialog
          ref={pauseDialogRef}
          aria-labelledby="game-paused-title"
          aria-describedby="game-paused-description"
          onCancel={(event) => event.preventDefault()}
          className="match-results-dialog m-auto w-[calc(100%-2rem)] max-w-lg overflow-clip rounded-2xl bg-linear-to-b from-slate-900 to-slate-950 p-0 text-center text-text-light ring-1 ring-hazard/40 shadow-[0_0_90px_rgba(246,201,69,0.18),0_30px_80px_rgba(0,0,0,0.9)] backdrop:bg-black/85 backdrop:backdrop-blur-md"
        >
          <div
            aria-hidden="true"
            className="game-tape-march h-1.5 bg-[repeating-linear-gradient(135deg,var(--color-hazard)_0_10px,var(--color-text-dark)_10px_20px)] opacity-80"
          />
          <div className="flex flex-col items-center gap-4 px-6 py-7">
            <p className="m-0 inline-flex items-center gap-2 rounded-full bg-hazard/10 px-4 py-1 text-xs font-black uppercase tracking-[0.25em] text-hazard ring-1 ring-hazard/40">
              <span className="h-2 w-2 rounded-full bg-hazard shadow-[0_0_8px_rgba(246,201,69,0.9)]" aria-hidden="true" />
              Match Paused
            </p>
            <h2
              id="game-paused-title"
              className="game-title-shine m-0 bg-clip-text text-4xl font-black uppercase tracking-[0.06em] text-transparent drop-shadow-[0_4px_0_rgba(0,0,0,0.6)]"
            >
              Game Paused
            </h2>
            {scheduledResumeLabel && (
              <p className="m-0 text-xs font-bold uppercase tracking-wider text-cyan-300">
                Scheduled resume: {scheduledResumeLabel}
              </p>
            )}
            <output
              aria-label="Pause countdown"
              className="rounded-xl bg-slate-950/90 px-5 py-2 font-mono text-3xl font-black tracking-wider text-hazard ring-1 ring-hazard/40"
            >
              {formatPauseCountdown(pauseSecondsLeft)}
            </output>
            <p id="game-paused-description" className="m-0 text-xs text-text-muted">
              Game timers are paused. If fewer than 2 players rejoin on time, the match is deleted.
            </p>
            {pausedChoice && (
              <p className="m-0 rounded-lg bg-cyan-400/10 px-3 py-1.5 text-xs font-semibold text-cyan-200 ring-1 ring-cyan-400/30">
                Paused during {pausedChoicePlayer}&apos;s {pausedChoiceLabel} choice (Register {pausedChoice.registerNumber}) —
                choice timer is frozen until resume.
              </p>
            )}
            <p className="m-0 text-xs font-bold uppercase tracking-wider text-metal-light">
              {readyPlayers.length} / {players.length} players ready · {connectedPlayers.length} connected
            </p>
            <div className="flex w-full flex-col gap-2.5">
              <Button className="w-full" disabled={isReadyToResume} onClick={onResumeReady}>
                {isReadyToResume ? 'Ready — waiting for players…' : 'Ready to Resume'}
              </Button>
              {onLeaveToMenu && (
                <Button className="w-full" size="small" variant="secondary" onClick={onLeaveToMenu}>
                  Back to Menu (Rejoin Later)
                </Button>
              )}
            </div>
            {isHost && (
              <div className="mt-1 flex w-full flex-col gap-3.5 rounded-xl bg-white/[0.03] p-4 ring-1 ring-white/10">
                <p className="m-0 text-[11px] font-black uppercase tracking-[0.2em] text-metal">Host Controls</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <Button size="small" variant="secondary" onClick={() => prolongByMinutes(2)}>
                    Prolong +2 min
                  </Button>
                  <Button size="small" variant="secondary" onClick={() => prolongByMinutes(5)}>
                    Prolong +5 min
                  </Button>
                </div>
                <div className="flex items-stretch gap-2">
                  <input
                    type="datetime-local"
                    aria-label="New resume date and time"
                    min={minProlongInput}
                    value={prolongDateTimeInput}
                    onChange={(event) => {
                      setProlongDateTimeInput(event.target.value);
                      setProlongTimeError('');
                    }}
                    className="min-w-0 flex-1 rounded-lg border border-white/20 bg-slate-950 px-3 py-2 font-mono text-xs text-white [color-scheme:dark] focus:border-hazard focus:outline-none"
                  />
                  <Button size="small" className="shrink-0 px-4" variant="secondary" onClick={submitCustomProlongTime}>
                    Prolong
                  </Button>
                </div>
                {prolongTimeError && (
                  <p role="alert" className="m-0 text-xs font-semibold text-robot-orange">
                    {prolongTimeError}
                  </p>
                )}
                <div className="flex flex-col items-center gap-1.5 border-t border-white/10 pt-3">
                  <Button className="w-full" size="small" disabled={!canResumeEarly} onClick={onResumeEarly}>
                    Resume Early
                  </Button>
                  <span className="text-[11px] text-text-muted">
                    {canResumeEarly
                      ? absentCountForEarlyResume > 0
                        ? `${absentCountForEarlyResume} absent player(s) will be kicked.`
                        : 'All present players will resume now.'
                      : 'At least 2 players must rejoin or be ready to resume early.'}
                  </span>
                </div>
              </div>
            )}
          </div>
        </dialog>
      )}
    </>
  );
}
