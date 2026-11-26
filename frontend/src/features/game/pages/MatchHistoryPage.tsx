import roboRallyImage from '../../../assets/hero.png';
import { Button } from '../../../foundation/components/button/Button';
import { MenuScreen } from '../../../shared/components/menu-screen/MenuScreen';
import { MatchHistoryList } from '../components/history/MatchHistoryList';
import { useMatchHistory } from '../hooks/useMatchHistory';

interface MatchHistoryPageProps {
  username: string;
  onBack: () => void;
  onWatchReplay: (matchId: string) => void;
}

export function MatchHistoryPage({ username, onBack, onWatchReplay }: MatchHistoryPageProps) {
  const { history, isLoading, error, refresh } = useMatchHistory();

  return (
    <MenuScreen img={roboRallyImage} panelClassName="max-w-5xl" subtitle={`Pilot ${username}`} title="Match History">
      <div className="flex flex-col gap-4">
        {/* Header Action Bar */}
        <div className="flex items-center justify-between gap-3">
          <p className="m-0 text-sm text-text-muted">
            Review your past race performances, podium standings, and checkpoint progress.
          </p>
          <div className="flex items-center gap-2">
            <Button disabled={isLoading} onClick={refresh} size="small" variant="secondary">
              {isLoading ? 'Refreshing…' : 'Refresh'}
            </Button>
            <Button onClick={onBack} size="small" variant="secondary">
              Back to Menu
            </Button>
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <p className="m-0 rounded border border-hazard/40 bg-hazard/10 p-3 text-sm text-hazard" role="alert">
            {error}
          </p>
        )}

        {/* Loading Spinner or List */}
        {isLoading && history.length === 0 ? (
          <div className="flex justify-center py-12 text-text-muted">
            <span>Loading pilot match logs…</span>
          </div>
        ) : (
          <MatchHistoryList history={history} onWatchReplay={onWatchReplay} />
        )}
      </div>
    </MenuScreen>
  );
}
