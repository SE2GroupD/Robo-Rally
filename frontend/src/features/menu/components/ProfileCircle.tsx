import { cn } from '../../../utils/cn';

interface ProfileCircleProps {
  username: string;
  /** A picture for the player, such as their avatar or favourite robot. Without one, their first letter is shown. */
  pictureSrc?: string;
  /** A visitor who is not logged in cannot have a profile. */
  isGuest?: boolean;
  onClick: () => void;
}

/** A round picture with a "My Profile" label under it; the whole thing is one button. */
export function ProfileCircle({ username, pictureSrc, isGuest = false, onClick }: ProfileCircleProps) {
  const initial = username.trim().charAt(0).toUpperCase() || '?';

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        type="button"
        aria-describedby={isGuest ? 'profile-guest-note' : undefined}
        title={isGuest ? 'You need to log in to edit your profile.' : 'Open my profile'}
        disabled={isGuest}
        onClick={onClick}
        className={cn(
          'group flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border-0 bg-transparent p-1',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard',
          'disabled:cursor-not-allowed',
        )}
      >
        <span
          data-testid="profile-circle"
          className={cn(
            'flex h-16 w-16 items-center justify-center overflow-hidden rounded-full',
            'border-2 border-hazard bg-black/60 text-2xl font-black text-hazard',
            'shadow-[0_6px_18px_rgba(0,0,0,0.6)] transition-[background-color,box-shadow,transform] duration-200',
            'group-hover:scale-105 group-hover:bg-black/80 group-hover:shadow-[0_0_20px_rgba(246,201,69,0.5)]',
            'group-focus-visible:scale-105 group-active:scale-95',
            'group-disabled:border-metal-dark group-disabled:text-metal-dark group-disabled:shadow-none',
            'group-disabled:group-hover:scale-100',
          )}
        >
          {pictureSrc ? (
            <img src={pictureSrc} alt="" className="h-full w-full object-contain p-1.5" />
          ) : (
            <span aria-hidden="true">{initial}</span>
          )}
        </span>
        <span
          className={cn(
            'rounded-full bg-black/60 px-3 py-0.5 text-[0.7rem] font-black uppercase tracking-[0.18em] text-hazard',
            'shadow-[0_2px_8px_rgba(0,0,0,0.5)] ring-1 ring-hazard/40 transition-colors duration-200',
            'group-hover:bg-hazard group-hover:text-text-dark group-focus-visible:bg-hazard group-focus-visible:text-text-dark',
            'group-disabled:text-metal-dark group-disabled:ring-metal-dark/50',
            'group-disabled:group-hover:bg-black/60 group-disabled:group-hover:text-metal-dark',
          )}
        >
          My Profile
        </span>
      </button>
      {isGuest && (
        <p className="m-0 max-w-44 rounded-md bg-black/60 px-2 py-1 text-right text-xs text-text-muted" id="profile-guest-note">
          You need to log in to edit your profile.
        </p>
      )}
    </div>
  );
}
