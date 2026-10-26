import { cn } from '../../../../../utils/cn';
import { AVATAR_MAP } from '../../../data/avatars';

/** The six robots on the starting line, lit up for each seat in the squad. */
export function RobotLineup({ count }: { count: number }) {
  return (
    <div
      className="relative flex items-end justify-center gap-2 rounded-lg border border-metal-dark bg-black/40 px-4 pb-3 pt-4 shadow-[inset_0_0_24px_rgba(0,0,0,0.6)] sm:gap-3"
      aria-hidden="true"
    >
      <div className="absolute inset-x-4 bottom-2 h-1 rounded-full bg-[repeating-linear-gradient(135deg,var(--color-hazard)_0_8px,var(--color-text-dark)_8px_16px)] opacity-60" />
      {[1, 2, 3, 4, 5, 6].map((seat) => {
        const active = seat <= count;
        return (
          <img
            key={seat}
            src={AVATAR_MAP[seat]}
            alt=""
            className={cn(
              'relative h-11 w-11 transition-[opacity,filter] duration-300 sm:h-12 sm:w-12',
              active ? 'drop-shadow-[0_0_10px_rgba(246,201,69,0.55)]' : 'opacity-25 grayscale',
            )}
          />
        );
      })}
    </div>
  );
}
