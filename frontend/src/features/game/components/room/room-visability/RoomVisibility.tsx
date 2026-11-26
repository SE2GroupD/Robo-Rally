import { cn } from '../../../../../utils/cn';
import { LobbyHeading } from '../lobby/LobbyPanel';
import { tileClasses } from '../lobby/tileClasses';
import { BroadcastIcon, LockIcon } from '../lobby/LobbyIcons';

interface RoomVisibilityProps {
  publicRoom: boolean;
  onChange: (publicRoom: boolean) => void;
}

const OPTIONS = [
  { publicRoom: false, label: 'Private', Icon: LockIcon },
  { publicRoom: true, label: 'Public', Icon: BroadcastIcon },
];

export function RoomVisibility({ publicRoom, onChange }: RoomVisibilityProps) {
  return (
    <div className="flex flex-1 flex-col">
      <LobbyHeading>Room visibility</LobbyHeading>
      <fieldset className="m-0 mt-4 grid grid-cols-2 gap-2 border-0 p-0" aria-label="Room visibility">
        {OPTIONS.map(({ publicRoom: value, label, Icon }) => (
          <button
            key={label}
            type="button"
            aria-pressed={value === publicRoom}
            onClick={() => onChange(value)}
            className={cn('flex items-center justify-center gap-2 px-3 py-3 font-bold', tileClasses(value === publicRoom))}
          >
            <Icon />
            {label}
          </button>
        ))}
      </fieldset>
      <p className="mb-0 mt-3 text-sm text-text-muted" aria-live="polite">
        {publicRoom
          ? 'Your room appears under Public battles on the Join Battle page while waiting for players.'
          : 'Only players with your room code can join.'}
      </p>
    </div>
  );
}
