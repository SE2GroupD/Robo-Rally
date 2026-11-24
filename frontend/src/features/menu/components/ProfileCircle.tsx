import { cn } from '../../../utils/cn';

interface ProfileCircleProps {
  username: string;
  /** A picture for the player, such as their avatar or favourite robot. Without one, their first letter is shown. */
  pictureSrc?: string;
  /** A visitor who is not logged in cannot have a profile. */
  isGuest?: boolean;
  onClick: () => void;
}

/** A round button that opens the player's profile. */
export function ProfileCircle({ username, pictureSrc, isGuest = false, onClick }: ProfileCircleProps) {
  const initial = username.trim().charAt(0).toUpperCase() || '?';

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        type="button"
        aria-label="My Profile"
        aria-describedby={isGuest ? 'profile-guest-note' : undefined}
        title={isGuest ? 'You need to log in to edit your profile.' : 'My Profile'}
        disabled={isGuest}
        onClick={onClick}
        className={cn(
          'flex h-14 w-14 cursor-pointer items-center justify-center overflow-hidden rounded-full',
          'border-2 border-hazard bg-black/60 text-xl font-black text-hazard',
          'shadow-[0_6px_18px_rgba(0,0,0,0.6)] transition-[background-color,box-shadow,transform] duration-200',
          'hover:scale-105 hover:bg-black/80 hover:shadow-[0_0_18px_rgba(246,201,69,0.45)]',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard',
          'disabled:cursor-not-allowed disabled:border-metal-dark disabled:text-metal-dark disabled:shadow-none disabled:hover:scale-100',
        )}
      >
        {pictureSrc ? (
          <img src={pictureSrc} alt="" className="h-full w-full object-contain p-1" />
        ) : (
          <span aria-hidden="true">{initial}</span>
        )}
      </button>
      {isGuest && (
        <p className="m-0 max-w-40 text-right text-xs text-text-muted" id="profile-guest-note">
          You need to log in to edit your profile.
        </p>
      )}
    </div>
  );
}
