import { useMemo, useState } from 'react';
import type { MatchHistoryItem } from '../../types/MatchHistory';
import { MatchHistoryCard } from './MatchHistoryCard';

interface MatchHistoryListProps {
  history: MatchHistoryItem[];
  onWatchReplay: (matchId: string) => void;
}

type FilterMode = 'ALL' | 'BATTLE' | 'TRAINING';

export function MatchHistoryList({ history, onWatchReplay }: MatchHistoryListProps) {
  const [filter, setFilter] = useState<FilterMode>('ALL');

  const filteredHistory = useMemo(() => {
    return history.filter((item) => {
      if (filter === 'BATTLE') return !item.training;
      if (filter === 'TRAINING') return item.training;
      return true;
    });
  }, [history, filter]);

  // Overall Statistics computation
  const stats = useMemo(() => {
    const total = history.length;
    const wins = history.filter((m) => m.myResult?.won).length;
    const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;
    return { total, wins, winRate };
  }, [history]);

  return (
    <div className="flex flex-col gap-5">
      {/* Pilot Career Stats Bar */}
      <section
        aria-label="Pilot Career Statistics"
        className="grid grid-cols-3 gap-3 rounded-lg border border-metal-light bg-black/20 p-4 text-center sm:gap-6"
      >
        <div>
          <span className="block text-xs font-bold uppercase tracking-wider text-text-muted">Matches Played</span>
          <span className="text-2xl font-black text-text-light sm:text-3xl">{stats.total}</span>
        </div>
        <div>
          <span className="block text-xs font-bold uppercase tracking-wider text-text-muted">Victories</span>
          <span className="text-2xl font-black text-hazard sm:text-3xl">{stats.wins}</span>
        </div>
        <div>
          <span className="block text-xs font-bold uppercase tracking-wider text-text-muted">Win Rate</span>
          <span className="text-2xl font-black text-text-light sm:text-3xl">{stats.winRate}%</span>
        </div>
      </section>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-metal-dark bg-black/20 p-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'ALL'}
            onClick={() => setFilter('ALL')}
            className={`rounded px-3 py-1 text-xs font-bold uppercase tracking-wider transition-colors ${
              filter === 'ALL' ? 'bg-hazard text-black font-black' : 'text-text-muted hover:text-text-light'
            }`}
          >
            All ({history.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'BATTLE'}
            onClick={() => setFilter('BATTLE')}
            className={`rounded px-3 py-1 text-xs font-bold uppercase tracking-wider transition-colors ${
              filter === 'BATTLE' ? 'bg-hazard text-black font-black' : 'text-text-muted hover:text-text-light'
            }`}
          >
            Battles
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'TRAINING'}
            onClick={() => setFilter('TRAINING')}
            className={`rounded px-3 py-1 text-xs font-bold uppercase tracking-wider transition-colors ${
              filter === 'TRAINING' ? 'bg-hazard text-black font-black' : 'text-text-muted hover:text-text-light'
            }`}
          >
            Training Runs
          </button>
        </div>

        <span className="text-xs text-text-muted">
          Showing {filteredHistory.length} of {history.length} records
        </span>
      </div>

      {/* History Items or Empty View */}
      {filteredHistory.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-metal-dark py-12 text-center">
          <p className="m-0 text-base font-bold text-text-muted">No matches recorded in this category yet.</p>
          <p className="m-0 mt-1 text-xs text-text-muted">
            Launch a training run or complete a battle room match to record your history!
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filteredHistory.map((item) => (
            <MatchHistoryCard key={item.matchId} match={item} onWatchReplay={onWatchReplay} />
          ))}
        </div>
      )}
    </div>
  );
}
