import { cn } from '../../../../../utils/cn';

interface RoomVisibilityProps {
  publicRoom: boolean;
  disabled: boolean;
  onChange: (publicRoom: boolean) => void;
}

const OPTIONS = [
  { publicRoom: false, label: 'Private', icon: '🔒' },
  { publicRoom: true, label: 'Public', icon: '🌐' },
];

export function RoomVisibility({ publicRoom, disabled, onChange }: RoomVisibilityProps) {
  return (
    <div className="flex flex-1 flex-col rounded-lg border-2 border-metal-dark bg-linear-to-b from-slate-700/60 to-slate-900/80 p-4 shadow-[inset_0_2px_0_rgba(255,255,255,0.08)]">
      <h2 className="m-0 text-[11px] font-bold uppercase tracking-[0.2em] text-metal">Room visibility</h2>
      <fieldset className="m-0 mt-3 grid grid-cols-2 gap-2 border-0 p-0" aria-label="Room visibility">
        {OPTIONS.map((option) => {
          const selected = option.publicRoom === publicRoom;
          return (
            <button
              key={option.label}
              type="button"
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => onChange(option.publicRoom)}
              className={cn(
                'flex cursor-pointer items-center justify-center gap-2 rounded border-2 px-3 py-3 font-bold',
                'transition-[background-color,border-color,box-shadow,color] duration-200',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard',
                'disabled:cursor-not-allowed disabled:opacity-40',
                selected
                  ? 'border-hazard bg-hazard/10 text-hazard shadow-[0_0_18px_rgba(246,201,69,0.25)]'
                  : 'border-metal-dark bg-black/25 text-metal-light enabled:hover:border-metal-light enabled:hover:bg-metal-ghost',
              )}
            >
              <span aria-hidden="true">{option.icon}</span>
              {option.label}
            </button>
          );
        })}
      </fieldset>
      <p className="mb-0 mt-3 text-sm text-text-muted" aria-live="polite">
        {publicRoom
          ? 'Your room appears in Public Rooms while waiting for players.'
          : 'Only players with your room code can join.'}
      </p>
    </div>
  );
}
