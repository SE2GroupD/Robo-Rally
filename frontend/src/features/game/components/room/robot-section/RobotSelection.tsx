import type { ReactNode } from 'react';
import { cn } from '../../../../../utils/cn';
import { AVATAR_MAP } from '../../../data/avatars';
import { LobbyPanel } from '../lobby/LobbyPanel';
import { tileClasses } from '../lobby/tileClasses';

interface RobotSelectionProps {
  selectedAvatarId: number | null;
  takenAvatarIds: number[];
  favouriteRobotId?: number | null;
  onSaveFavourite?: (avatarId: number) => void;
  favouriteSaving?: boolean;
  favouriteError?: string;
  disabled?: boolean;
  onSelect: (avatarId: number) => void;
  /** Shown under the robots once one is picked, such as naming it. */
  children?: ReactNode;
}

export function RobotSelection({
  selectedAvatarId,
  takenAvatarIds,
  favouriteRobotId,
  onSaveFavourite,
  favouriteSaving = false,
  favouriteError,
  disabled = false,
  onSelect,
  children,
}: RobotSelectionProps) {
  return (
    <LobbyPanel
      title="Your robot"
      hint={selectedAvatarId === null ? 'Pick a robot, then give it a name.' : 'Give it a name, or keep the one it came with.'}
    >
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {[1, 2, 3, 4, 5, 6].map((avatarId) => {
          const selected = selectedAvatarId === avatarId;
          const taken = takenAvatarIds.includes(avatarId);

          return (
            <button
              key={avatarId}
              type="button"
              disabled={disabled || taken}
              onClick={() => onSelect(avatarId)}
              aria-pressed={selected}
              className={cn('relative flex min-h-20 items-center justify-center', tileClasses(selected))}
            >
              {favouriteRobotId === avatarId && (
                <span className="absolute right-1 top-1 text-hazard" aria-label="Favourite robot">
                  ★
                </span>
              )}
              <img
                src={AVATAR_MAP[avatarId]}
                alt={`Robot ${avatarId}`}
                className={cn('h-12 w-12 transition-transform duration-200', selected && 'scale-110')}
              />
            </button>
          );
        })}
      </div>
      {favouriteRobotId != null && (
        <output className="mb-0 mt-3 block text-sm text-amber-200">
          {takenAvatarIds.includes(favouriteRobotId)
            ? 'Your favourite robot is already chosen. Pick another robot for this battle.'
            : selectedAvatarId === favouriteRobotId
              ? 'Your favourite robot is selected. You can change it for this battle.'
              : 'Your favourite robot is marked with a star. You can choose it if you like.'}
        </output>
      )}
      {selectedAvatarId !== null && onSaveFavourite && (
        <button
          type="button"
          disabled={disabled || favouriteSaving || selectedAvatarId === favouriteRobotId}
          onClick={() => onSaveFavourite(selectedAvatarId)}
          className="mt-3 rounded-lg border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-sm font-bold text-amber-200 transition-colors hover:bg-amber-400/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard disabled:cursor-not-allowed disabled:opacity-60"
        >
          {favouriteSaving
            ? 'Saving favourite…'
            : selectedAvatarId === favouriteRobotId
              ? '★ Saved as favourite'
              : '☆ Save as favourite'}
        </button>
      )}
      {favouriteError && (
        <p role="alert" className="mb-0 mt-2 text-sm text-red-300">
          {favouriteError}
        </p>
      )}
      {children}
    </LobbyPanel>
  );
}
