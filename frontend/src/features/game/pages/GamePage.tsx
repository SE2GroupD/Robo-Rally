import { playerAvatar } from '../data/avatars';
import battleRoomImage from '../../../assets/hero.png';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { cn } from '../../../utils/cn';
import { useRoomSession } from '../hooks/useRoomSession';
import { useGameState } from '../hooks/useGameState';
import { useGameReplay } from '../hooks/useGameReplay';
import { RevealedRegisters } from '../components/gameplay/RevealedRegisters';
import { useInGameSocket } from '../hooks/useInGameSocket';
import {
  prolongGamePause,
  requestGamePause,
  resumeGameEarly,
  startChoiceTimer,
  submitPauseResumeReady,
  submitPauseVote,
} from '../api/gameApi';
import { toTileData } from '../data/serverTiles';
import { Map } from '../components/map/Map';
import { ProgrammingPhase } from '../components/programming/ProgrammingPhase';
import { AutoProgramNotice } from '../components/programming/AutoProgramNotice';
import { RaceProgress } from '../components/gameplay/race-progress/RaceProgress';
import { RoundStatus } from '../components/gameplay/RoundStatus';
import { RoutineChoice } from '../components/gameplay/RoutineChoice';
import { RebootChoice } from '../components/gameplay/RebootChoice';
import { GameHeading } from '../components/gameplay/GameHeading';
import { GamePausePanel } from '../components/gameplay/GamePausePanel';
import { ReconnectingOverlay } from '../components/gameplay/ReconnectingOverlay';
import { PhaseTrack } from '../components/gameplay/PhaseTrack';
import { SoundToggle } from '../components/gameplay/SoundToggle';
import { ChoiceTimer, ChoiceTimeoutNotice, ChoiceWaitingNotice } from '../components/gameplay/ChoiceTimer';
import { useCheckpointBursts } from '../hooks/useCheckpointBursts';
import { MatchResultsDialog } from '../components/gameplay/match-results/MatchResultsDialog';
import { useMatchResults } from '../hooks/useMatchResults';
import { useMatchReplay } from '../hooks/useMatchReplay';
import { MatchReplayControls } from '../components/gameplay/match-replay/MatchReplayControls';
import { RoomUnavailable } from '../components/room/RoomUnavailable';
import { PausedGamesReminder } from '../components/room/PausedGamesReminder';
import { KickedNotice } from '../components/room/kick-player/KickedNotice';
import { KickPlayerDialog } from '../components/room/kick-player/KickPlayerDialog';
import { GameStoppedDialog } from '../components/gameplay/GameStoppedDialog';
import { useKickPlayer } from '../hooks/useKickPlayer';
import { BattleIntro } from '../components/room/start-countdown/StartCountdown';
import { Navigate } from 'react-router-dom';
import { Button } from '../../../foundation/components/button/Button';

import type { JoinedRoom } from '../api/roomApi';
import type { StepAwayPauseSnapshot } from '../hooks/useRoomManager';
import type { LiveGameState } from '../types/GameRecoveryResponse';

interface GamePageProps {
  room: JoinedRoom | null;
  isStarting: boolean;
  error: string;
  onRetry: () => void;
  onBack: () => void;
  /** Steps back to the menu without stopping the ongoing match so the player can rejoin later. */
  onStepAway?: (pauseSnapshot?: StepAwayPauseSnapshot) => void;
  /** Other paused matches the player belongs to, shown as a reminder so they can rejoin on time. */
  otherPausedRooms?: readonly JoinedRoom[];
  onRejoinPausedGame?: (gameId: string) => void;
  onRefreshPausedRooms?: () => void;
}

/** How long the screen waits in the dark for the board before showing the game regardless. */
const REVEAL_TIMEOUT_MS = 10_000;
/** How long "GO!" takes to fly away once the game is shown. */
const INTRO_RELEASE_MS = 1000;
const EMPTY_MATCH_REPLAY = [] as const;

// Solo and multiplayer games share the same active-game view.
export function GamePage({
  room,
  isStarting,
  error,
  onRetry,
  onBack,
  onStepAway,
  otherPausedRooms,
  onRejoinPausedGame,
  onRefreshPausedRooms,
}: GamePageProps) {
  // A refresh loses the in-memory room, so there is nothing to show.
  if (!room && !isStarting && !error) return <Navigate to="/main-menu" replace />;

  return (
    // Clipped rather than hidden: hidden overflow can still be scrolled (by focus moving into view, for one),
    // which would nudge the whole screen.
    <div className="game-enter flex h-dvh flex-col overflow-clip bg-factory-bg text-white">
      {isStarting && <output className="m-0">Starting game…</output>}
      {error && (
        <>
          <p role="alert" className="m-0 text-hazard">
            {error}
          </p>
          <Button onClick={onRetry}>Try Again</Button>
          <Button variant="secondary" onClick={onBack}>
            Back to Menu
          </Button>
        </>
      )}
      {room && (
        <ActiveGame
          key={room.gameId}
          initialRoom={room}
          onLeft={onBack}
          onStepAway={onStepAway}
          otherPausedRooms={otherPausedRooms}
          onRejoinPausedGame={onRejoinPausedGame}
          onRefreshPausedRooms={onRefreshPausedRooms}
        />
      )}
    </div>
  );
}

function ActiveGame({
  initialRoom,
  onLeft,
  onStepAway,
  otherPausedRooms,
  onRejoinPausedGame,
  onRefreshPausedRooms,
}: {
  initialRoom: JoinedRoom;
  onLeft: () => void;
  onStepAway?: (pauseSnapshot?: StepAwayPauseSnapshot) => void;
  otherPausedRooms?: readonly JoinedRoom[];
  onRejoinPausedGame?: (gameId: string) => void;
  onRefreshPausedRooms?: () => void;
}) {
  const [viewControlsTarget, setViewControlsTarget] = useState<HTMLDivElement | null>(null);
  const session = useRoomSession({ initialRoom, onLeft });
  const { room, busy, error, closed, kicked, leave, leaveWithoutRedirect } = session;
  const [departedState, setDepartedState] = useState<LiveGameState | null>(null);
  const kick = useKickPlayer(session);
  const [kickTargetId, setKickTargetId] = useState<string | null>(null);
  const kickTarget = room.players.find((player) => player.playerId === kickTargetId);
  const started = room.status === 'STARTED';
  const {
    state: liveState,
    hand,
    synchronized,
    unavailable,
    refresh,
    error: gameError,
  } = useGameState(room.gameId, started && !closed && !departedState, true);
  const canKeepGame = Boolean(liveState?.winner || liveState?.matchReplay?.length);
  const detachedState = departedState ?? ((closed || unavailable) && canKeepGame ? liveState : null);
  const state = detachedState ?? liveState;

  useEffect(() => {
    if (closed || unavailable || kicked || departedState) {
      try {
        const raw = localStorage.getItem('roborally.activeRoom');
        if (raw && (JSON.parse(raw) as { gameId?: string } | null)?.gameId === room.gameId) {
          localStorage.removeItem('roborally.activeRoom');
        }
      } catch {
        localStorage.removeItem('roborally.activeRoom');
      }
    }
  }, [closed, unavailable, kicked, departedState, room.gameId]);
  const {
    robots,
    robotFx,
    progressState,
    isReplaying,
    playback,
    programmingRound,
    revealed: revealedRegisters,
    replacements,
  } = useGameReplay(state);
  const [requestingPause, setRequestingPause] = useState(false);
  const pauseState = state?.pauseState ?? null;
  const isPauseVoteOpen = pauseState?.status === 'OPEN';
  const isGamePaused = pauseState?.status === 'PASSED' && !isReplaying;
  const isPausePending = pauseState?.status === 'PENDING_ACTIVATION';
  const canRequestPause = Boolean(
    state &&
    !detachedState &&
    !state.winner &&
    !state.stopped &&
    pauseState?.status !== 'OPEN' &&
    !isPausePending &&
    pauseState?.status !== 'PASSED' &&
    !(pauseState?.pausedInCurrentRound && pauseState.round === state.round),
  );
  const liveCelebrating = useCheckpointBursts(progressState?.checkpointProgress);
  const matchReplay = useMatchReplay(state?.matchReplay ?? EMPTY_MATCH_REPLAY);
  const replayFrame = matchReplay.active ? matchReplay.frame : null;
  const visibleRegisters = matchReplay.active ? replayFrame?.revealedRegisters : state?.stopped ? undefined : revealedRegisters;
  const displayRobots = replayFrame?.robots ?? robots;
  const displayProgress = replayFrame?.checkpointProgress ?? progressState?.checkpointProgress ?? [];
  const displayPlayback =
    replayFrame?.phase && replayFrame.registerNumber
      ? {
          registerNumber: replayFrame.registerNumber,
          phase: replayFrame.phase,
          cards: replayFrame.cards,
          replacements: replayFrame.replacements,
          damage: replayFrame.damage,
          rebooted: replayFrame.rebooted,
          beams: replayFrame.beams,
        }
      : playback;
  const celebrating = replayFrame ? new Set(replayFrame.checkpointEvents.map((event) => event.playerId)) : liveCelebrating;
  const showResultsRef = useRef<HTMLButtonElement>(null);
  const results = useMatchResults(state, room.players, isReplaying);

  const { readinessState, sendReadyStatus } = useInGameSocket(
    started && !closed && !detachedState ? room.gameId : undefined,
    room.playerId,
    state?.round,
    state?.readyPlayers,
    synchronized,
  );

  // The countdown's "Are you ready?" stays up in the dark until the board is fully drawn; then "GO!" answers it
  // and the game rises behind it. Errors, a closed room or a board that never arrives still end the wait.
  const [boardShown, setBoardShown] = useState(false);
  const [waitedTooLong, setWaitedTooLong] = useState(false);
  const onBoardShown = useCallback(() => setBoardShown(true), []);
  useEffect(() => {
    const timer = setTimeout(() => setWaitedTooLong(true), REVEAL_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, []);
  const [revealed, setRevealed] = useState(false);
  const reveal = useCallback(() => setRevealed(true), []);
  const [introGone, setIntroGone] = useState(false);
  useEffect(() => {
    if (!revealed) return;
    const timer = setTimeout(() => setIntroGone(true), INTRO_RELEASE_MS);
    return () => clearTimeout(timer);
  }, [revealed]);

  // Show the choice only after the player has seen the preceding moves.
  const pendingChoice =
    detachedState || isGamePaused ? undefined : state?.pendingChoices.find((choice) => choice.playerId === room.playerId);
  const myChoice =
    pendingChoice?.kind !== 'REBOOT_DIRECTION' && (isReplaying || !progressState || progressState !== state)
      ? undefined
      : pendingChoice;
  const otherPlayerChoice =
    !detachedState && !isGamePaused && !isReplaying && progressState === state
      ? state?.pendingChoices.find((choice) => choice.playerId !== room.playerId && choice.kind !== 'REBOOT_DIRECTION')
      : undefined;

  const choiceToStart =
    synchronized && !isGamePaused && !isPauseVoteOpen && myChoice?.kind !== 'REBOOT_DIRECTION' && !myChoice?.deadline
      ? myChoice?.presentationId
      : null;
  useEffect(() => {
    if (!choiceToStart) return;
    let active = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const begin = () => {
      void startChoiceTimer(room.gameId, choiceToStart)
        .then(() => {
          if (active) refresh();
        })
        .catch(() => {
          if (active) retry = setTimeout(begin, 1000);
        });
    };
    begin();
    return () => {
      active = false;
      clearTimeout(retry);
    };
  }, [choiceToStart, room.gameId, refresh]);

  const mapRobots = displayRobots.map((robot) => {
    const index = Math.max(
      0,
      room.players.findIndex((player) => player.playerId === robot.playerId),
    );

    return {
      ...robot,
      avatarId: playerAvatar(robot.playerId, room.players) ?? 1,
      hue: index * 60,
      playedCard: displayPlayback?.cards[robot.playerId],
      replacementCard: displayPlayback?.replacements?.[robot.playerId],
      damageTaken: displayPlayback?.damage?.[robot.playerId],
      rebooted: displayPlayback?.rebooted?.includes(robot.playerId),
      fx: matchReplay.active ? undefined : robotFx[robot.playerId],
      celebrating: celebrating.has(robot.playerId),
    };
  });

  const raceOver = Boolean(state?.winner || state?.stopped || detachedState);
  const isHost = room.playerId === room.hostPlayerId;
  const handleStepAway = onStepAway
    ? () => onStepAway({ paused: isGamePaused, pauseEndsAtEpochMs: pauseState?.pauseEndsAtEpochMs ?? null })
    : undefined;

  async function leaveWithReplay() {
    if (raceOver || !state?.matchReplay?.length) {
      await leave();
      return;
    }
    const replaySnapshot = state;
    if (await leaveWithoutRedirect()) setDepartedState(replaySnapshot);
  }

  if (!detachedState && kicked)
    return (
      <div className="flex flex-1 items-center justify-center p-4">
        <KickedNotice reason={kicked.reason} onLeft={onLeft} />
      </div>
    );
  if (!detachedState && (closed || unavailable)) return <RoomUnavailable onLeft={onLeft} />;
  return (
    <>
      {!introGone && <BattleIntro ready={boardShown || waitedTooLong || Boolean(error || gameError)} onGo={reveal} />}
      <div className={cn('relative isolate flex flex-1 flex-col min-h-0 overflow-clip', revealed ? 'game-enter' : 'opacity-0')}>
        <div
          aria-hidden="true"
          className="game-backdrop pointer-events-none absolute inset-0 -z-10"
          style={{ '--game-backdrop-image': `url(${battleRoomImage})` } as CSSProperties}
        />
        {/* A soft vignette pulls the eye to the middle of the screen. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 shadow-[inset_0_0_220px_rgba(0,0,0,0.85)]"
        />
        {busy && (
          <div className="pointer-events-none absolute top-20 right-4 z-30 flex items-center gap-2 rounded-full bg-slate-950/90 px-3 py-1 text-xs text-text-muted ring-1 ring-white/10 shadow-md backdrop-blur-sm">
            <span className="inline-block h-2 w-2 animate-ping rounded-full bg-hazard" />
            Updating room…
          </div>
        )}

        {(gameError || error) && !detachedState && !state?.stopped && !results.open && (
          <ReconnectingOverlay message={gameError || error} onBackToMenu={!raceOver ? handleStepAway : undefined} />
        )}
        {!detachedState && state?.stopped && !matchReplay.active && (
          <GameStoppedDialog
            busy={busy}
            error={error}
            canReplay={matchReplay.frameCount > 0}
            onWatchReplay={matchReplay.start}
            onLeave={leave}
            onLeaveAnyway={onLeft}
          />
        )}
        {detachedState && !results.results && !matchReplay.active && (
          <GameStoppedDialog
            busy={false}
            error=""
            canReplay={matchReplay.frameCount > 0}
            variant="replay-available"
            description={
              departedState
                ? 'You left the room. Watch the completed rounds, or return to the main menu.'
                : 'The room closed, but the completed rounds are still available to watch.'
            }
            onWatchReplay={matchReplay.start}
            onLeave={onLeft}
          />
        )}
        {kickTarget && (
          <KickPlayerDialog
            player={kickTarget}
            onCancel={() => setKickTargetId(null)}
            onConfirm={(reason) => {
              setKickTargetId(null);
              void kick(kickTarget.playerId, reason);
            }}
          />
        )}
        {results.results && (
          <MatchResultsDialog
            results={results.results}
            currentPlayerId={room.playerId}
            open={results.open}
            busy={busy}
            error={error}
            returnFocusRef={showResultsRef}
            onDismiss={results.dismiss}
            onWatchReplay={matchReplay.start}
            onLeave={detachedState ? onLeft : leave}
          />
        )}
        <header className="relative z-10 flex min-h-[72px] shrink-0 items-center gap-5 bg-linear-to-b from-slate-900/95 to-slate-950/90 px-6 shadow-[0_10px_30px_rgba(0,0,0,0.55)] backdrop-blur-md">
          {/* Hazard tape along the bottom edge of the header. */}
          <div
            aria-hidden="true"
            className="game-tape-march absolute inset-x-0 bottom-0 h-[3px] bg-[repeating-linear-gradient(135deg,var(--color-hazard)_0_10px,var(--color-text-dark)_10px_20px)] opacity-60 shadow-[0_0_12px_rgba(246,201,69,0.35)]"
          />
          <div className="shrink-0 border-r border-white/10 pr-5">
            <p className="game-title-shine m-0 bg-clip-text text-2xl font-black uppercase leading-none tracking-[0.1em] text-transparent drop-shadow-[0_3px_0_rgba(0,0,0,0.55)]">
              Robo <span className="text-hazard">Rally</span>
            </p>
          </div>
          <div className="min-w-0 flex-1">
            <p className="m-0 text-[10px] font-bold uppercase tracking-[0.2em] text-metal" aria-hidden="true">
              Course
            </p>
            <p className="m-0 truncate text-sm font-bold text-text-light" title={state?.layout?.name}>
              {state?.layout?.name}
            </p>
          </div>
          <div ref={setViewControlsTarget} className="shrink-0" />
          {state && (!raceOver || matchReplay.active) && (
            <PhaseTrack phase={isReplaying || matchReplay.active || state.pendingChoices.length > 0 ? 'activate' : 'program'} />
          )}
          {state && (
            <div className="min-w-0 max-w-md">
              <RoundStatus
                state={state}
                players={room.players}
                currentPlayerId={room.playerId}
                isReplaying={isReplaying || matchReplay.active}
                isMatchReplay={matchReplay.active}
                replayRound={replayFrame?.round}
                playback={displayPlayback}
              />
            </div>
          )}
          {results.available && !matchReplay.active && (
            <Button ref={showResultsRef} size="small" className="shrink-0" disabled={busy || isGamePaused} onClick={results.show}>
              Show results
            </Button>
          )}
          {state && !raceOver && (
            <button
              type="button"
              aria-label="Pause Game"
              title="Pause Game"
              disabled={busy || !canRequestPause}
              onClick={() => setRequestingPause(true)}
              className={cn(
                'flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg ring-1 transition-[translate,background-color,color] duration-150 hover:-translate-y-0.5 motion-reduce:transition-none',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard',
                'disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0',
                pauseState?.status === 'OPEN' || isPausePending || isGamePaused
                  ? 'bg-hazard/15 text-hazard ring-hazard/50'
                  : 'bg-white/[0.04] text-metal ring-white/10 hover:text-metal-light',
              )}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            </button>
          )}
          <SoundToggle />
          {!raceOver && handleStepAway && (
            <Button size="small" className="shrink-0" disabled={busy} onClick={handleStepAway} variant="secondary">
              Back to Menu
            </Button>
          )}
          <Button
            size="small"
            className="shrink-0"
            disabled={busy || isGamePaused}
            onClick={detachedState ? onLeft : leaveWithReplay}
            variant="secondary"
          >
            {detachedState ? 'Back to Menu' : 'Leave Room'}
          </Button>
        </header>
        {!raceOver && (
          <GamePausePanel
            pauseState={pauseState}
            players={room.players}
            disconnectedPlayerIds={state?.disconnectedPlayerIds ?? []}
            pendingChoices={state?.pendingChoices ?? []}
            currentPlayerId={room.playerId}
            isHost={isHost}
            requestingPause={requestingPause}
            isGamePaused={isGamePaused}
            onLeaveToMenu={handleStepAway}
            onCancelRequest={() => setRequestingPause(false)}
            onRequestPause={async (resumeAtEpochMs) => {
              setRequestingPause(false);
              try {
                await requestGamePause(room.gameId, resumeAtEpochMs);
                refresh();
              } catch {
                // Server state refreshes over WebSocket.
              }
            }}
            onVote={async (approve) => {
              try {
                await submitPauseVote(room.gameId, approve);
                refresh();
              } catch {
                // Server state refreshes over WebSocket.
              }
            }}
            onResumeReady={async () => {
              try {
                await submitPauseResumeReady(room.gameId, true);
                refresh();
              } catch {
                // Server state refreshes over WebSocket.
              }
            }}
            onProlong={async (newResumeAtEpochMs) => {
              try {
                await prolongGamePause(room.gameId, newResumeAtEpochMs);
                refresh();
              } catch {
                // Server state refreshes over WebSocket.
              }
            }}
            onResumeEarly={async () => {
              try {
                await resumeGameEarly(room.gameId);
                refresh();
              } catch {
                // Server state refreshes over WebSocket.
              }
            }}
          />
        )}
        <div
          className={cn(
            'grid min-h-0 min-w-0 flex-1 grid-cols-[184px_minmax(0,1fr)] xl:grid-cols-[248px_minmax(0,1fr)]',
            isGamePaused && 'pointer-events-none select-none',
          )}
        >
          <aside
            aria-label="Race standings"
            className="flex min-h-0 flex-col overflow-clip border-r border-white/5 bg-linear-to-b from-slate-900/70 to-slate-950/80 p-4 shadow-[inset_-12px_0_24px_rgba(0,0,0,0.25)] backdrop-blur-md"
          >
            <GameHeading className="mb-3">
              Players <span className="font-bold tabular-nums text-metal">· {room.players.length}</span>
            </GameHeading>
            {state && (
              <RaceProgress
                players={room.players}
                progress={displayProgress}
                totalCheckpoints={progressState?.totalCheckpoints ?? state.totalCheckpoints}
                currentPlayerId={room.playerId}
                winnerId={matchReplay.active ? undefined : progressState?.winner?.playerId}
                lockedInPlayerIds={state.lockedInPlayerIds}
                disconnectedPlayerIds={state.disconnectedPlayerIds ?? []}
                readinessState={readinessState}
                registerCounts={state.registerCounts}
                showRegisterProgress={!raceOver && programmingRound !== null}
                onKick={isHost && !raceOver && !isGamePaused ? setKickTargetId : undefined}
              />
            )}
            {!!visibleRegisters?.length && (
              <RevealedRegisters
                registers={visibleRegisters}
                replacements={replayFrame ? replayFrame.registerReplacements : replacements}
                players={room.players}
              />
            )}
          </aside>
          {state ? (
            <ProgrammingPhase
              roomId={room.gameId}
              round={raceOver ? null : programmingRound}
              completed={(raceOver && !isReplaying) || isGamePaused}
              recoveredHand={hand ?? null}
              synchronized={synchronized && !isGamePaused && !isPausePending}
              onSettled={refresh}
              onCardsLocked={() => sendReadyStatus(true)}
              activeRegister={displayPlayback?.registerNumber}
              footer={
                replayFrame && (
                  <MatchReplayControls
                    frame={replayFrame}
                    frameIndex={matchReplay.frameIndex}
                    frameCount={matchReplay.frameCount}
                    playing={matchReplay.playing}
                    speed={matchReplay.speed}
                    players={room.players}
                    onTogglePlaying={matchReplay.togglePlaying}
                    onPrevious={matchReplay.previous}
                    onNext={matchReplay.next}
                    onSeek={matchReplay.seek}
                    onSpeedChange={matchReplay.setSpeed}
                    onExit={detachedState && !results.results ? onLeft : matchReplay.stop}
                  />
                )
              }
              pendingAction={
                myChoice &&
                (myChoice.kind === 'REBOOT_DIRECTION' ? (
                  <RebootChoice
                    key={`${state.round}/${myChoice.registerNumber}/reboot`}
                    roomId={room.gameId}
                    choice={myChoice}
                    expectedRound={state.round}
                    disabled={!synchronized || isPauseVoteOpen}
                    pauseVoteOpen={isPauseVoteOpen}
                    onSettled={refresh}
                  />
                ) : (
                  <RoutineChoice
                    key={`${state.round}/${myChoice.registerNumber}`}
                    roomId={room.gameId}
                    choice={myChoice}
                    expectedRound={state.round}
                    disabled={!synchronized || isPauseVoteOpen || Boolean(myChoice.presentationId && !myChoice.deadline)}
                    pauseVoteOpen={isPauseVoteOpen}
                    onSettled={refresh}
                  />
                ))
              }
              board={
                <>
                  <Map
                    viewControlsTarget={viewControlsTarget}
                    layout={state.layout}
                    width={state.width}
                    height={state.height}
                    tiles={state.tiles.map(toTileData)}
                    robots={mapRobots}
                    currentPlayerId={room.playerId}
                    phase={displayPlayback?.phase}
                    laserBeams={displayPlayback?.beams}
                    beamKey={`${state.round}/${displayPlayback?.registerNumber}/${displayPlayback?.phase}/${matchReplay.active ? matchReplay.frameIndex : 'live'}`}
                    onShown={onBoardShown}
                    revealed={revealed}
                    nextCheckpoint={displayProgress.find((entry) => entry.playerId === room.playerId)?.nextCheckpoint}
                  />
                  {otherPausedRooms && otherPausedRooms.length > 0 && onRejoinPausedGame && (
                    <div className="pointer-events-none absolute inset-x-4 top-3 z-40 flex justify-center">
                      <PausedGamesReminder
                        pausedRooms={otherPausedRooms}
                        onRejoin={onRejoinPausedGame}
                        onRefresh={onRefreshPausedRooms}
                      />
                    </div>
                  )}
                  {!matchReplay.active && (
                    <>
                      {!isGamePaused && <ChoiceTimer state={state} programmingAvailable={!isReplaying} />}
                      <div
                        aria-label="Game notifications"
                        className="absolute left-4 top-14 z-40 flex max-h-[calc(100%-4rem)] max-w-[calc(100%-2rem)] flex-col gap-3 overflow-y-auto"
                      >
                        {otherPlayerChoice && (
                          <ChoiceWaitingNotice
                            choice={otherPlayerChoice}
                            playerName={
                              room.players.find((player) => player.playerId === otherPlayerChoice.playerId)?.playerName ??
                              'A player'
                            }
                          />
                        )}
                        <AutoProgramNotice hand={hand?.hand} />
                        <ChoiceTimeoutNotice
                          state={state}
                          playerNames={Object.fromEntries(room.players.map((player) => [player.playerId, player.playerName]))}
                        />
                      </div>
                    </>
                  )}
                </>
              }
            />
          ) : (
            <output className="flex items-center justify-center text-white">Loading game…</output>
          )}
        </div>
      </div>
    </>
  );
}
