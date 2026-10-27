import type { ReactNode } from 'react';
import { cn } from '../../../../../utils/cn';
import { AVATAR_MAP } from '../../../data/avatars';
import { LobbyPanel } from '../lobby/LobbyPanel';
import { tileClasses } from '../lobby/tileClasses';

interface RobotSelectionProps {
  selectedAvatarId: number | null;
  takenAvatarIds: number[];
  disabled?: boolean;
  onSelect: (avatarId: number) => void;
  /** Shown under the robots once one is picked, such as naming it. */
  children?: ReactNode;
}

export function RobotSelection({ selectedAvatarId, takenAvatarIds, disabled = false, onSelect, children }: RobotSelectionProps) {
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
              className={cn('flex min-h-20 items-center justify-center', tileClasses(selected))}
            >
              <img
                src={AVATAR_MAP[avatarId]}
                alt={`Robot ${avatarId}`}
                className={cn('h-12 w-12 transition-transform duration-200', selected && 'scale-110')}
              />
            </button>
          );
        })}
      </div>
      {children}
    </LobbyPanel>
  );
}
