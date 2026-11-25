import { useState } from 'react';
import type { JoinedRoom, KickReason } from '../../../api/roomApi';
import { AVATAR_MAP } from '../../../data/avatars';
import { cn } from '../../../../../utils/cn';
import { LobbyPanel } from '../lobby/LobbyPanel';
import { KickIcon } from '../lobby/LobbyIcons';
import { KickPlayerDialog } from '../kick-player/KickPlayerDialog';
import { PlayerProfileDialog } from '../../profile/PlayerProfileDialog';

/** A small status line: green when done, amber while still missing. */
function Status({ done, label }: { done: boolean; label: string }) {
  return (
    <span className={cn('flex items-center gap-1.5 text-xs font-semibold', done ? 'text-emerald-300' : 'text-amber-300')}>
      <span className={cn('h-1.5 w-1.5 rounded-full', done ? 'bg-emerald-400' : 'bg-amber-400')} aria-hidden="true" />
      {label}
    </span>
  );
}

type Player = JoinedRoom['players'][number];
const isReady = (player: Player) =>
  player.avatarId !== null &&
  player.avatarId !== undefined &&
  player.startPosition !== null &&
  player.startPosition !== undefined;

interface PlayerSectionProps {
  room: JoinedRoom;
  /** Given to the host only: every guest row gets a Kick button. */
  onKick?: (playerId: string, reason: KickReason | null) => void;
}

export function PlayerSection({ room, onKick }: PlayerSectionProps) {
  const maxPlayers = room.maxPlayers ?? 6;
  const [kickTarget, setKickTarget] = useState<Player | null>(null);
  const [profileTarget, setProfileTarget] = useState<Player | null>(null);
  // Players already ready when the lobby opened do not flash; anyone who becomes ready later does.
  const [readyOnOpen, setReadyOnOpen] = useState(() => room.players.filter(isReady).map((player) => player.playerId));
  const stillReady = readyOnOpen.filter((id) => room.players.some((player) => player.playerId === id && isReady(player)));
  if (stillReady.length !== readyOnOpen.length) setReadyOnOpen(stillReady);
  return (
    <LobbyPanel
      title="Players"
      aside={
        <div
          className="flex items-center gap-2 rounded-full bg-black/40 px-3 py-1"
          aria-label={`${room.players.length} of ${maxPlayers} players`}
        >
          <span className="flex gap-1" aria-hidden="true">
            {Array.from({ length: maxPlayers }, (_, seat) => (
              <span key={seat} className={cn('h-2 w-2 rounded-full', seat < room.players.length ? 'bg-hazard' : 'bg-white/15')} />
            ))}
          </span>
          <span className="text-sm font-bold tabular-nums text-text-light">
            {room.players.length} / {maxPlayers}
          </span>
        </div>
      }
    >
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {room.players.map((player) => {
          const hasRobot = player.avatarId !== null && player.avatarId !== undefined;
          const hasPosition = player.startPosition !== null && player.startPosition !== undefined;
          const ready = isReady(player);

          return (
            <li
              key={player.playerId}
              className={cn(
                'lobby-row-enter relative flex flex-wrap items-center justify-between gap-3 overflow-hidden rounded-lg bg-white/[0.04] p-2.5',
                player.playerId === room.playerId && 'bg-hazard/[0.06] ring-1 ring-hazard/25',
              )}
            >
              {ready && !readyOnOpen.includes(player.playerId) && (
                <span
                  data-testid="ready-flash"
                  className="lobby-ready-flash pointer-events-none absolute inset-0 bg-emerald-400/40"
                  aria-hidden="true"
                />
              )}
              <div className="relative flex min-w-0 items-center gap-3">
                {player.avatarId && AVATAR_MAP[player.avatarId] ? (
                  <img
                    src={AVATAR_MAP[player.avatarId]}
                    alt={`Robot ${player.avatarId}`}
                    className="h-10 w-10 shrink-0 rounded-lg bg-black/40 p-1 object-contain"
                  />
                ) : (
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-black/40 text-sm font-bold text-text-muted"
                    title="No robot selected"
                  >
                    ?
                  </div>
                )}
                <div className="min-w-0">
                  {player.robotName && (
                    <span className="block truncate font-mono text-base font-black tracking-wide text-hazard">
                      {player.robotName}
                    </span>
                  )}
                  <span className="block truncate">
                    <button
                      type="button"
                      aria-label={`View ${player.playerName}'s profile`}
                      onClick={() => setProfileTarget(player)}
                      className="cursor-pointer rounded-sm border-0 bg-transparent p-0 text-sm font-medium text-white underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard"
                    >
                      {player.playerName}
                    </button>
                    <span className="ml-1.5 text-xs text-text-muted">
                      {player.playerId === room.hostPlayerId ? 'Host' : 'Guest'}
                      {player.playerId === room.playerId ? ' · You' : ''}
                    </span>
                  </span>
                </div>
              </div>

              <div className="relative flex flex-wrap items-center gap-4">
                <Status done={hasRobot} label={hasRobot ? 'Robot ✓' : 'No robot'} />
                <Status done={hasPosition} label={hasPosition ? 'Tile ✓' : 'No tile'} />
                <span
                  className={cn(
                    'rounded-full px-3 py-1 text-xs font-black uppercase tracking-wider',
                    ready ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/15 text-amber-300',
                  )}
                >
                  {ready ? 'Ready' : 'Not ready'}
                </span>
                {onKick && player.playerId !== room.hostPlayerId && (
                  <button
                    type="button"
                    aria-label={`Kick ${player.playerName}`}
                    onClick={() => setKickTarget(player)}
                    className={cn(
                      'flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-xs font-black uppercase tracking-wider',
                      'bg-white/[0.04] text-metal-light ring-1 ring-white/10 transition-[background-color,color,box-shadow] duration-200',
                      'hover:bg-robot-orange/15 hover:text-robot-orange hover:ring-robot-orange/50',
                      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard',
                    )}
                  >
                    <KickIcon />
                    Kick
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {room.players.length < maxPlayers && (
        <ul className="m-0 mt-1.5 grid list-none grid-cols-2 gap-1.5 p-0 sm:grid-cols-5">
          {Array.from({ length: maxPlayers - room.players.length }, (_, seat) => (
            <li
              key={`open-${seat}`}
              className="flex items-center gap-2 rounded-lg bg-white/[0.02] px-2.5 py-2 text-xs text-text-muted/70"
            >
              <span className="h-5 w-5 rounded-md bg-black/30" aria-hidden="true" />
              Open seat
            </li>
          ))}
        </ul>
      )}
      {profileTarget && (
        <PlayerProfileDialog
          playerId={profileTarget.playerId}
          playerName={profileTarget.playerName}
          onClose={() => setProfileTarget(null)}
        />
      )}
      {kickTarget && onKick && (
        <KickPlayerDialog
          player={kickTarget}
          onCancel={() => setKickTarget(null)}
          onConfirm={(reason) => {
            setKickTarget(null);
            onKick(kickTarget.playerId, reason);
          }}
        />
      )}
    </LobbyPanel>
  );
}
