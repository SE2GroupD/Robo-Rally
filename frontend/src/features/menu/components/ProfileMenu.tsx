import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { cn } from '../../../utils/cn';

interface ProfileMenuProps {
  username: string;
  /** A picture for the player, such as their avatar or favourite robot. Without one, their first letter is shown. */
  pictureSrc?: string;
  /** A visitor who is not logged in cannot have a profile. */
  isGuest?: boolean;
  onEditProfile: () => void;
  onChangePassword: () => void;
  onLogout: () => void;
  onDeleteAccount: () => void;
}

const itemClasses = cn(
  'flex w-full cursor-pointer items-center gap-3 rounded-lg border-0 bg-transparent px-3 py-2.5 text-left text-text-light',
  'transition-colors duration-150 hover:bg-white/10 focus-visible:bg-white/10',
  'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-hazard',
);

/** A round picture with a "My Profile" label. Clicking it opens a small menu: Edit Profile, Change Password and Log Out. */
export function ProfileMenu({
  username,
  pictureSrc,
  isGuest = false,
  onEditProfile,
  onChangePassword,
  onLogout,
  onDeleteAccount,
}: ProfileMenuProps) {
  const initial = username.trim().charAt(0).toUpperCase() || '?';
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (open) itemRefs.current[0]?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, [open]);

  function handleKeyDown(event: KeyboardEvent) {
    if (!open) return;
    if (event.key === 'Tab') {
      // Like any menu, Tab leaves it and the focus carries on to the next control.
      setOpen(false);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    const items = itemRefs.current.filter((item): item is HTMLButtonElement => item !== null);
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const moves: Record<string, number> = {
      ArrowDown: (current + 1) % items.length,
      ArrowUp: (current - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    };
    if (event.key in moves) {
      event.preventDefault();
      items[moves[event.key]]?.focus();
    }
  }

  function choose(action: () => void) {
    setOpen(false);
    action();
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div
        ref={containerRef}
        role="presentation"
        className="relative"
        onKeyDown={handleKeyDown}
        onBlur={(event) => {
          // Tabbing away from the menu closes it; clicking inside it does not.
          if (event.relatedTarget && !containerRef.current?.contains(event.relatedTarget as Node)) setOpen(false);
        }}
      >
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-describedby={isGuest ? 'profile-guest-note' : undefined}
          title={isGuest ? 'You need to log in to edit your profile.' : 'Open the profile menu'}
          disabled={isGuest}
          onClick={() => setOpen((wasOpen) => !wasOpen)}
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
              open && 'scale-105 shadow-[0_0_20px_rgba(246,201,69,0.5)]',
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
              open && 'bg-hazard text-text-dark',
            )}
          >
            My Profile
          </span>
        </button>

        {open && (
          <div className="absolute right-0 top-full z-30 mt-2 w-60 overflow-hidden rounded-xl border-2 border-panel-border/90 bg-panel/95 p-1.5 text-text-light shadow-[0_18px_36px_rgba(0,0,0,0.7)] backdrop-blur-sm">
            <p className="m-0 truncate px-3 pb-2 pt-1.5 text-xs text-text-muted">
              Signed in as <span className="font-bold text-white">{username}</span>
            </p>
            <div role="menu" aria-label="Profile menu" className="flex flex-col gap-0.5">
              <button
                ref={(element) => {
                  itemRefs.current[0] = element;
                }}
                type="button"
                role="menuitem"
                aria-label="Edit Profile"
                className={itemClasses}
                onClick={() => choose(onEditProfile)}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5 shrink-0 text-hazard"
                  aria-hidden="true"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm font-bold">Edit Profile</span>
                  <span className="text-xs text-text-muted">Robot, avatar and bio</span>
                </span>
              </button>
              <button
                ref={(element) => {
                  itemRefs.current[1] = element;
                }}
                type="button"
                role="menuitem"
                aria-label="Change Password"
                className={itemClasses}
                onClick={() => choose(onChangePassword)}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5 shrink-0 text-hazard"
                  aria-hidden="true"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="8" cy="15" r="4" />
                  <path d="m11 12 9-9" />
                  <path d="m16 7 3 3" />
                  <path d="m14 9 2 2" />
                </svg>
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm font-bold">Change Password</span>
                  <span className="text-xs text-text-muted">Account security</span>
                </span>
              </button>
              <hr className="mx-2 my-0.5 h-px border-0 bg-white/10" />
              <button
                ref={(element) => {
                  itemRefs.current[2] = element;
                }}
                type="button"
                role="menuitem"
                aria-label="Log Out"
                className={cn(itemClasses, 'hover:text-robot-orange focus-visible:text-robot-orange')}
                onClick={() => choose(onLogout)}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5 shrink-0 text-robot-orange"
                  aria-hidden="true"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <path d="m16 17 5-5-5-5" />
                  <path d="M21 12H9" />
                </svg>
                <span className="text-sm font-bold">Log Out</span>
              </button>
                            <hr className="mx-2 my-0.5 h-px border-0 bg-white/10" />
              <button
                ref={(element) => {
                  itemRefs.current[3] = element;
                }}
                type="button"
                role="menuitem"
                aria-label="Delete Account"
                className={cn(itemClasses, 'hover:text-red-400 focus-visible:text-red-400')}
                onClick={() => choose(onDeleteAccount)}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5 shrink-0 text-red-500"
                  aria-hidden="true"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3 6h18" />
                  <path d="M8 6V4h8v2" />
                  <path d="M19 6l-1 14H6L5 6" />
                </svg>
                <span className="text-sm font-bold">Delete Account</span>
              </button>
            </div>
          </div>
        )}
      </div>
      {isGuest && (
        <p className="m-0 max-w-44 rounded-md bg-black/60 px-2 py-1 text-right text-xs text-text-muted" id="profile-guest-note">
          You need to log in to edit your profile.
        </p>
      )}
    </div>
  );
}
