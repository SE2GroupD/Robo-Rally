import type { MatchResults } from '../../../types/MatchResults';
import { cn } from '../../../../../utils/cn';
import { ResultRobot } from './ResultRobot';

const places = [
  {
    rank: 1,
    label: '1st',
    column: 'sm:col-start-2 sm:row-start-1',
    accent: 'text-hazard',
    pedestal: 'h-16 from-hazard/35 to-hazard/5 ring-hazard/50',
    robot: 'h-[min(8rem,15vh)] w-[min(8rem,15vh)]',
  },
  {
    rank: 2,
    label: '2nd',
    column: 'sm:col-start-1 sm:row-start-1',
    accent: 'text-metal-light',
    pedestal: 'h-11 from-metal-light/25 to-metal-light/5 ring-metal-light/40',
    robot: 'h-[min(5.5rem,11vh)] w-[min(5.5rem,11vh)]',
  },
  {
    rank: 3,
    label: '3rd',
    column: 'sm:col-start-3 sm:row-start-1',
    accent: 'text-robot-orange',
    pedestal: 'h-7 from-robot-orange/30 to-robot-orange/5 ring-robot-orange/40',
    robot: 'h-[min(5.5rem,11vh)] w-[min(5.5rem,11vh)]',
  },
];

/** The top three on stepped pedestals, the winner in a spotlight with turning rays. */
export function RacePodium({ results, currentPlayerId }: { results: MatchResults; currentPlayerId: string }) {
  return (
    <div aria-label="Race podium" className="grid items-end gap-3 sm:grid-cols-3">
      {places.map(({ rank, label, column, accent, pedestal, robot }) => {
        const racers = results.standings.filter((entry) => entry.rank === rank);
        if (!racers.length) return null;
        return (
          <section key={rank} aria-label={`${label} place`} className={cn('lobby-fade-in flex min-w-0 flex-col', column)}>
            <div className="flex flex-col gap-3 px-2 pb-3">
              {racers.map((racer) => (
                <div key={racer.playerId} className="flex flex-col items-center text-center">
                  <div className="relative flex items-center justify-center">
                    {rank === 1 && <span aria-hidden="true" className="game-victory-rays absolute -inset-16 rounded-full" />}
                    <span
                      aria-hidden="true"
                      className={cn('absolute inset-0 rounded-full blur-2xl', rank === 1 ? 'bg-hazard/30' : 'bg-white/5')}
                    />
                    <ResultRobot
                      avatarId={racer.avatarId}
                      className={cn('relative drop-shadow-[0_10px_16px_rgba(0,0,0,0.7)]', robot)}
                    />
                  </div>
                  <p className="m-0 mt-2 max-w-full break-words text-base font-black">{racer.playerName}</p>
                  {racer.playerId === currentPlayerId && (
                    <span className="mt-1 rounded-full bg-hazard px-2 text-[10px] font-black uppercase leading-4 tracking-widest text-text-dark">
                      You
                    </span>
                  )}
                  <p className="m-0 mt-1 text-xs text-text-muted">
                    {racer.completedCheckpoints}/{results.totalCheckpoints} checkpoints
                  </p>
                </div>
              ))}
            </div>
            {/* The pedestal: taller for a better place. */}
            <div
              className={cn(
                'flex items-center justify-center rounded-t-xl bg-linear-to-b ring-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]',
                pedestal,
              )}
            >
              <h3 className={cn('m-0 text-2xl font-black italic', accent)}>
                {label}
                <span className="ml-2 text-[10px] font-bold not-italic uppercase tracking-wider">
                  {racers.length > 1 ? 'Tied' : 'Place'}
                </span>
              </h3>
            </div>
          </section>
        );
      })}
    </div>
  );
}
