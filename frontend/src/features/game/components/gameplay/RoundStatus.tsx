import type { ReactNode } from 'react';
import { cn } from '../../../../utils/cn';
import type { JoinedRoom } from '../../api/roomApi';
import type { BoardStateDto, PendingChoiceDto, ResolutionPhase } from '../../types/GameStateDto';
import type { Playback } from '../../hooks/useGameReplay.ts';

const PHASE_LABELS: Record<ResolutionPhase, string> = {
  CARD: 'Cards',
  EXPRESS_BELT: 'Express belts',
  BELT: 'Belts',
  PUSH_PANEL: 'Push panels',
  GEAR: 'Gears & checkpoints',
  BOARD_LASER: 'Board lasers',
  ROBOT_LASER: 'Robot lasers',
};

// What the round asks of a player holding each interactive card.
const CHOICE_PROMPTS: Record<string, { yours: string; theirs: string }> = {
  WEASEL_ROUTINE: { yours: 'Choose your Weasel Routine turn', theirs: 'to choose a Weasel Routine turn' },
  SANDBOX_ROUTINE: { yours: 'Choose your Sandbox Routine action', theirs: 'to choose a Sandbox Routine action' },
};
const REBOOT_PROMPT = { yours: 'Choose which way your robot faces', theirs: 'to pick a facing after a reboot' };
const GENERIC_PROMPT = { yours: 'Make your choice', theirs: 'to choose' };

function promptFor(choice: PendingChoiceDto) {
  if (choice.kind === 'REBOOT_DIRECTION') return REBOOT_PROMPT;
  return (choice.card && CHOICE_PROMPTS[choice.card]) || GENERIC_PROMPT;
}

interface RoundStatusProps {
  state: BoardStateDto;
  players: JoinedRoom['players'];
  currentPlayerId: string;
  isReplaying: boolean;
  /** The register and phase the replay is showing. */
  playback?: Playback | null;
  isMatchReplay?: boolean;
  replayRound?: number;
}

type StatusTone = 'act' | 'wait' | 'busy' | 'done';

// The light at the left of the pill: yellow when the player must act, cyan while robots move.
const TONE_LIGHT: Record<StatusTone, string> = {
  act: 'bg-hazard shadow-[0_0_10px_rgba(246,201,69,0.9)] animate-pulse motion-reduce:animate-none',
  wait: 'bg-amber-300/70',
  busy: 'bg-cyan-300 shadow-[0_0_10px_rgba(103,232,249,0.8)] animate-pulse motion-reduce:animate-none',
  done: 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]',
};

function StatusPill({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  return (
    <section
      aria-live="polite"
      className={cn(
        'flex min-w-0 flex-wrap items-center gap-2 rounded-2xl bg-slate-900/80 px-4 py-1.5 text-sm text-slate-200 ring-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_6px_18px_rgba(0,0,0,0.4)]',
        tone === 'act' ? 'ring-hazard/50' : 'ring-white/10',
      )}
    >
      <span className={cn('h-2 w-2 shrink-0 rounded-full', TONE_LIGHT[tone])} aria-hidden="true" />
      {children}
    </section>
  );
}

function RoundLabel({ round }: { round?: number }) {
  return <span className="font-black uppercase tracking-wider text-hazard">Round {round}</span>;
}

export function RoundStatus({
  state,
  players,
  currentPlayerId,
  isReplaying,
  playback,
  isMatchReplay,
  replayRound,
}: RoundStatusProps) {
  if (isReplaying) {
    return (
      <StatusPill tone="busy">
        <RoundLabel round={replayRound ?? state.lastResolution?.round} />
        <span className="text-slate-500">•</span>
        {isMatchReplay ? 'Watching replay' : 'Resolving moves…'}
        {playback && (
          <span className="font-bold text-text-light">
            Register {playback.registerNumber} · {PHASE_LABELS[playback.phase] ?? playback.phase}
          </span>
        )}
      </StatusPill>
    );
  }

  if (state.winner) {
    return (
      <StatusPill tone="done">
        <span className="font-bold text-metal-light">Match complete</span>
      </StatusPill>
    );
  }

  if (state.pendingChoices.length > 0) {
    const choosing = players.filter((player) => state.pendingChoices.some((choice) => choice.playerId === player.playerId));
    const isYourChoice = choosing.some((player) => player.playerId === currentPlayerId);
    // Show the prompt for this player's own choice; otherwise for the first one the round waits on.
    const prompt = promptFor(
      state.pendingChoices.find((choice) => choice.playerId === currentPlayerId) ?? state.pendingChoices[0],
    );
    return (
      <StatusPill tone={isYourChoice ? 'act' : 'wait'}>
        <RoundLabel round={state.round} />
        <span className="text-slate-500">•</span>
        {isYourChoice ? (
          <span className="font-black text-text-light">{prompt.yours}</span>
        ) : (
          <>
            <span className="text-slate-300">Waiting for</span>
            <span className="min-w-0 truncate font-medium text-white">
              {choosing.map((player) => player.playerName).join(', ') || 'a player'}
            </span>
            <span className="text-slate-300">{prompt.theirs}</span>
          </>
        )}
      </StatusPill>
    );
  }

  const waitingFor = players.filter((player) => !state.lockedInPlayerIds.includes(player.playerId));
  const isYourTurn = waitingFor.some((player) => player.playerId === currentPlayerId);

  return (
    <StatusPill tone={isYourTurn ? 'act' : waitingFor.length > 0 ? 'wait' : 'done'}>
      <RoundLabel round={state.round} />
      <span className="text-slate-500">•</span>
      {isYourTurn ? (
        <>
          <span className="font-black text-text-light">Your turn</span>
          <span className="text-slate-300">Choose 5 cards</span>
        </>
      ) : waitingFor.length > 0 ? (
        <>
          <span className="text-slate-300">Waiting for</span>
          <span className="min-w-0 truncate font-medium text-white">
            {waitingFor.map((player) => player.playerName).join(', ')}
          </span>
        </>
      ) : (
        <span className="text-slate-300">All players are ready</span>
      )}
    </StatusPill>
  );
}
