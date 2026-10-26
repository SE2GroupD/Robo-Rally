import type { JoinedRoom } from '../../../api/roomApi';
import { AVATAR_MAP } from '../../../data/avatars';

export function PlayerSection({ room }: { room: JoinedRoom }) {
  const maxPlayers = room.maxPlayers ?? 6;
  return (
    <section className="rounded border border-metal-light p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="m-0 text-lg font-bold">Players</h2>
        <div
          className="flex items-center gap-2 rounded-full border border-metal-dark bg-black/30 px-3 py-1"
          aria-label={`${room.players.length} of ${maxPlayers} players`}
        >
          <span className="flex gap-1" aria-hidden="true">
            {Array.from({ length: maxPlayers }, (_, seat) => (
              <span
                key={seat}
                className={
                  seat < room.players.length ? 'h-2 w-2 rounded-full bg-hazard' : 'h-2 w-2 rounded-full border border-metal-dark'
                }
              />
            ))}
          </span>
          <span className="text-sm font-bold tabular-nums text-text-light">
            {room.players.length} / {maxPlayers}
          </span>
        </div>
      </div>

      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {room.players.map((player) => {
          const hasRobot = player.avatarId !== null && player.avatarId !== undefined;
          const hasPosition = player.startPosition !== null && player.startPosition !== undefined;
          const isReady = hasRobot && hasPosition;

          return (
            <li
              key={player.playerId}
              className="flex flex-wrap items-center justify-between gap-3 rounded border border-white/5 bg-slate-900/40 p-2.5"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                {player.avatarId && AVATAR_MAP[player.avatarId] ? (
                  <img
                    src={AVATAR_MAP[player.avatarId]}
                    alt={`Robot ${player.avatarId}`}
                    className="h-9 w-9 shrink-0 rounded border border-metal-light bg-slate-800 p-0.5 object-contain"
                  />
                ) : (
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-dashed border-metal-light bg-slate-900 text-xs text-text-muted"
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
                    <span className="text-sm font-medium text-white">{player.playerName}</span>
                    <span className="ml-1.5 text-xs text-text-muted">
                      {player.playerId === room.hostPlayerId ? 'Host' : 'Guest'}
                      {player.playerId === room.playerId ? ' · You' : ''}
                    </span>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {hasRobot ? (
                  <span className="rounded border border-emerald-500/40 bg-emerald-950/70 px-2 py-0.5 text-xs text-emerald-300">
                    Robot ✓
                  </span>
                ) : (
                  <span className="rounded border border-amber-500/40 bg-amber-950/70 px-2 py-0.5 text-xs text-amber-300">
                    No robot
                  </span>
                )}

                {hasPosition ? (
                  <span className="rounded border border-emerald-500/40 bg-emerald-950/70 px-2 py-0.5 text-xs text-emerald-300">
                    Tile ✓
                  </span>
                ) : (
                  <span className="rounded border border-amber-500/40 bg-amber-950/70 px-2 py-0.5 text-xs text-amber-300">
                    No tile
                  </span>
                )}

                {isReady ? (
                  <span className="rounded-full border border-emerald-500/50 bg-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                    Ready
                  </span>
                ) : (
                  <span className="rounded-full border border-amber-500/50 bg-amber-500/20 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                    Not ready
                  </span>
                )}
              </div>
            </li>
          );
        })}
        {Array.from({ length: Math.max(0, maxPlayers - room.players.length) }, (_, seat) => (
          <li
            key={`open-${seat}`}
            className="flex items-center gap-2 rounded border border-dashed border-metal-dark p-2.5 text-sm text-text-muted"
          >
            <span className="h-7 w-7 rounded border border-dashed border-metal-dark" aria-hidden="true" />
            Open seat
          </li>
        ))}
      </ul>
    </section>
  );
}
