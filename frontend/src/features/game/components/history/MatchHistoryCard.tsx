import { useState } from 'react';
import { Button } from '../../../../foundation/components/button/Button';
import { AVATAR_MAP } from '../../data/avatars';
import type { MatchHistoryItem } from '../../types/MatchHistory';

interface MatchHistoryCardProps {
  match: MatchHistoryItem;
  onWatchReplay: (matchId: string) => void;
}

export function MatchHistoryCard({ match, onWatchReplay }: MatchHistoryCardProps) {
  const [expanded, setExpanded] = useState(false);

  const won = match.myResult?.won ?? false;
  const isStopped = match.status === 'STOPPED';
  const myRank = match.myResult?.rank ?? '-';
  const myCheckpoints = match.myResult?.completedCheckpoints ?? 0;

  const dateFormatted = new Date(match.playedAt).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <article className="flex flex-col rounded-lg border border-metal-dark bg-black/25 p-4 transition-colors hover:border-metal-light">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left header: Map, Date, Mode */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-black uppercase tracking-wider ${
                won
                  ? 'bg-hazard/20 text-hazard ring-1 ring-hazard/50'
                  : isStopped
                    ? 'bg-orange-500/20 text-orange-400 ring-1 ring-orange-500/40'
                    : 'bg-slate-700/40 text-slate-300 ring-1 ring-slate-600'
              }`}
            >
              {won ? 'Victory' : isStopped ? 'Abandoned' : `Rank #${myRank}`}
            </span>
            <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-text-muted">
              {match.training ? 'Solo Training' : 'Multiplayer Battle'}
            </span>
          </div>

          <h3 className="m-0 mt-2 break-words text-lg font-black text-text-light">{match.mapName}</h3>
          <p className="m-0 mt-0.5 text-xs text-text-muted">
            {dateFormatted} · Room: <span className="font-mono text-slate-300">{match.roomCode}</span>
          </p>
        </div>

        {/* Center / stats metrics */}
        <div className="flex items-center gap-4 text-center sm:gap-6">
          <div>
            <span className="block text-xs uppercase tracking-wider text-text-muted">Checkpoints</span>
            <span className="text-base font-bold text-text-light">
              {myCheckpoints} / {match.totalCheckpoints}
            </span>
          </div>
          <div>
            <span className="block text-xs uppercase tracking-wider text-text-muted">Rounds</span>
            <span className="text-base font-bold text-text-light">{match.rounds}</span>
          </div>
          <div>
            <span className="block text-xs uppercase tracking-wider text-text-muted">Winner</span>
            <span className="text-sm font-semibold text-hazard">
              {match.winnerPlayerName ?? (isStopped ? 'No Winner' : 'Unknown')}
            </span>
          </div>
        </div>

        {/* Right expand toggle */}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            disabled={!match.replayAvailable}
            onClick={() => onWatchReplay(match.matchId)}
            size="small"
            title={match.replayAvailable ? 'Watch this match replay' : 'Replay was not recorded for this match'}
          >
            {match.replayAvailable ? 'Watch Replay' : 'Replay Unavailable'}
          </Button>
          <Button aria-expanded={expanded} onClick={() => setExpanded((prev) => !prev)} size="small" variant="secondary">
            {expanded ? 'Hide Details' : 'View Standings'}
          </Button>
        </div>
      </div>

      {/* Expanded Standings Accordion */}
      {expanded && (
        <div className="mt-4 border-t border-metal-dark/70 pt-3">
          <h4 className="m-0 mb-2 text-xs font-black uppercase tracking-wider text-text-muted">Final Race Standings</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-text-light">
              <thead>
                <tr className="border-b border-metal-dark/50 text-xs uppercase text-text-muted">
                  <th className="py-1.5 pr-2">Rank</th>
                  <th className="py-1.5 px-2">Pilot</th>
                  <th className="py-1.5 px-2">Robot</th>
                  <th className="py-1.5 px-2 text-right">Checkpoints</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-metal-dark/30">
                {match.standings.map((standing, index) => {
                  const isCurrent = standing.playerId === match.myResult?.playerId;
                  const avatarSrc =
                    standing.avatarId && AVATAR_MAP[standing.avatarId]
                      ? AVATAR_MAP[standing.avatarId]
                      : AVATAR_MAP[(index % 6) + 1];
                  return (
                    <tr
                      key={`${standing.playerId}-${index}`}
                      className={`transition-colors ${isCurrent ? 'bg-hazard/10 font-bold' : 'hover:bg-white/[0.02]'}`}
                    >
                      <td className="py-2 pr-2">
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-black ${
                            standing.rank === 1
                              ? 'bg-hazard text-black font-black'
                              : standing.rank === 2
                                ? 'bg-slate-300 text-black'
                                : standing.rank === 3
                                  ? 'bg-amber-700 text-white'
                                  : 'text-text-muted'
                          }`}
                        >
                          {standing.rank}
                        </span>
                      </td>
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-2">
                          {avatarSrc ? (
                            <img alt="" className="h-6 w-6 rounded-full" src={avatarSrc} />
                          ) : (
                            <div className="h-6 w-6 rounded-full bg-slate-800" />
                          )}
                          <span>
                            {standing.playerName} {isCurrent && <span className="text-xs text-hazard">(You)</span>}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-2 text-text-muted">{standing.robotName ?? 'Robot'}</td>
                      <td className="py-2 px-2 text-right">
                        {standing.completedCheckpoints} / {match.totalCheckpoints}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </article>
  );
}
