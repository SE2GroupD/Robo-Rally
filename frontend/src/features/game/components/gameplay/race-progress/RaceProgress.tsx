import type { JoinedRoom } from '../../../api/roomApi';
import type { CheckpointProgressDto } from '../../../types/GameStateDto';
import { rankRacePlayers } from '../../../data/raceStandings';
import { RacePlayerWidget, type RegisterProgress } from './RacePlayerWidget';
import { KickIcon } from '../../room/lobby/LobbyIcons';

interface RaceProgressProps {
  players: JoinedRoom['players'];
  progress: readonly CheckpointProgressDto[];
  totalCheckpoints: number;
  currentPlayerId: string;
  winnerId?: string;
  lockedInPlayerIds: string[];
  disconnectedPlayerIds?: readonly string[];
  readinessState: Record<string, boolean>;
  /** How many of the 5 registers each player has filled. Only the number, never which cards. */
  registerCounts?: Readonly<Record<string, number>>;
  /** Show the registers filled and the submitted mark: while the players are programming. */
  showRegisterProgress?: boolean;
  /** Given to the host while the race is on: every other player gets a Kick button. */
  onKick?: (playerId: string) => void;
}

export function RaceProgress({
  players,
  progress,
  totalCheckpoints,
  currentPlayerId,
  winnerId,
  lockedInPlayerIds,
  disconnectedPlayerIds = [],
  readinessState,
  registerCounts,
  showRegisterProgress = false,
  onKick,
}: RaceProgressProps) {
  const standings = rankRacePlayers(players, progress, winnerId);
  // A submitted program always counts as 5 of 5, whatever count came with the state.
  const registerProgressOf = (playerId: string): RegisterProgress => {
    const submitted = lockedInPlayerIds.includes(playerId);
    return { submitted, filled: submitted ? 5 : (registerCounts?.[playerId] ?? 0) };
  };
  return (
    <section aria-label="Race positions" className="min-h-0 w-full min-w-0 flex-1">
      <ol className="m-0 flex h-full list-none flex-col gap-2.5 p-0.5 pt-2.5">
        {standings.map((player) => {
          const isDisconnected = disconnectedPlayerIds.includes(player.playerId);
          return (
            <li key={player.playerId} className="lobby-row-enter relative flex max-h-[104px] min-h-0 min-w-0 flex-1 basis-0">
              <RacePlayerWidget
                player={player}
                totalCheckpoints={totalCheckpoints}
                isCurrentPlayer={player.playerId === currentPlayerId}
                ready={lockedInPlayerIds.includes(player.playerId) || Boolean(readinessState[player.playerId])}
                registerProgress={showRegisterProgress ? registerProgressOf(player.playerId) : undefined}
              />
              {isDisconnected && (
                <output className="pointer-events-none absolute -top-2 left-3 flex items-center gap-1 rounded-full bg-slate-900 px-1.5 text-[9px] font-black leading-4 tracking-wider text-hazard ring-1 ring-hazard/60">
                  <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-full bg-hazard" />
                  DISCONNECTED
                </output>
              )}
              {onKick && player.playerId !== currentPlayerId && (
                <button
                  type="button"
                  aria-label={`Kick ${player.playerName}`}
                  onClick={() => onKick(player.playerId)}
                  className="absolute -top-2 right-3 flex cursor-pointer items-center gap-1 rounded-full bg-slate-900 px-1.5 text-[9px] font-black leading-4 tracking-wider text-metal-light ring-1 ring-white/15 transition-[background-color,color,box-shadow] duration-200 hover:bg-robot-orange/20 hover:text-robot-orange hover:ring-robot-orange/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard"
                >
                  <KickIcon />
                  KICK
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
