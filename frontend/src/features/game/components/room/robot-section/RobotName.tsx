import { useRef, useState } from 'react';
import { Button } from '../../../../../foundation/components/button/Button';
import { AVATAR_MAP } from '../../../data/avatars';
import { cn } from '../../../../../utils/cn';
import { DiceIcon } from '../lobby/LobbyIcons';

const MAX_LENGTH = 20;

interface RobotNameProps {
  robotName: string;
  /** The robot the player picked; naming only shows once there is one. */
  avatarId: number;
  /** Names other robots in the room have saved or been offered. */
  takenNames: string[];
  error: string;
  disabled?: boolean;
  onSave: (robotName: string) => void;
  /** Asks the server for a name from the room's shared pool. */
  onSuggest: () => Promise<string | undefined>;
}

export function RobotName({ robotName, avatarId, takenNames, error, disabled = false, onSave, onSuggest }: RobotNameProps) {
  const [draft, setDraft] = useState(robotName);
  const [savedName, setSavedName] = useState(robotName);
  const [firstName] = useState(robotName);
  // A newly saved name replaces the draft.
  if (robotName !== savedName) {
    setSavedName(robotName);
    setDraft(robotName);
  }
  const taken = takenNames.some((name) => name.toLowerCase() === draft.trim().toLowerCase());
  const length = draft.trim().length;
  // Counts the player's own edits, so a suggestion that arrives after they typed does not overwrite their name.
  const edits = useRef(0);

  async function pickRandomName() {
    const editsAtRequest = edits.current;
    const suggestion = await onSuggest();
    if (suggestion && edits.current === editsAtRequest) setDraft(suggestion);
  }

  return (
    <section className="mt-5" aria-label="Name your robot">
      {/* Remounting on each new name replays the glow once. */}
      <div
        key={robotName}
        data-testid="robot-nameplate"
        className={cn(
          'mb-3 flex items-center gap-4 rounded-xl bg-linear-to-r from-hazard/10 via-slate-800/60 to-slate-900/40 p-3 ring-1 ring-white/10',
          'shadow-[inset_0_2px_0_rgba(255,255,255,0.08)]',
          robotName !== firstName && 'robot-nameplate-saved',
        )}
      >
        {/* The spotlight remounts for each robot, so a new pick powers up again. */}
        <div
          key={avatarId}
          data-testid="robot-spotlight"
          className="relative flex h-24 w-24 shrink-0 items-center justify-center"
        >
          <span
            className="robot-spotlight-pulse absolute -inset-6 rounded-full bg-[radial-gradient(circle,rgba(246,201,69,0.9)_0%,rgba(246,201,69,0.4)_35%,transparent_70%)]"
            aria-hidden="true"
          />
          <span
            className="absolute bottom-0 h-3 w-20 rounded-[50%] bg-hazard/25 ring-1 ring-hazard/50 shadow-[0_0_16px_rgba(246,201,69,0.5)]"
            aria-hidden="true"
          />
          <img
            src={AVATAR_MAP[avatarId]}
            alt=""
            className="robot-power-up relative h-20 w-20 drop-shadow-[0_6px_10px_rgba(0,0,0,0.6)]"
          />
        </div>
        <div className="min-w-0">
          <p className="m-0 text-[10px] font-bold uppercase tracking-[0.2em] text-metal">Unit designation</p>
          <p className="m-0 truncate font-mono text-3xl font-black tracking-wide text-hazard drop-shadow-[0_0_6px_rgba(246,201,69,0.45)]">
            {robotName}
          </p>
        </div>
      </div>
      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(draft);
        }}
      >
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <input
              id="robot-name"
              aria-label="Robot name"
              value={draft}
              disabled={disabled}
              onChange={(event) => {
                edits.current += 1;
                setDraft(event.target.value);
              }}
              aria-invalid={taken}
              aria-describedby={cn(error && 'robot-name-error', taken && 'robot-name-taken', 'robot-name-count')}
              className="w-full rounded-lg bg-black/45 px-3 py-2.5 pr-14 text-white ring-1 ring-white/10 transition-shadow focus:outline-none focus:ring-2 focus:ring-hazard"
            />
            <span
              id="robot-name-count"
              className={cn(
                'absolute right-3 top-1/2 -translate-y-1/2 text-xs tabular-nums',
                length > MAX_LENGTH ? 'font-bold text-red-400' : 'text-text-muted',
              )}
            >
              {length}/{MAX_LENGTH}
            </span>
          </div>
          <Button
            type="button"
            size="small"
            variant="secondary"
            title="Pick a random name no one in the room is using"
            disabled={disabled}
            onClick={pickRandomName}
            className="flex items-center gap-2"
          >
            <DiceIcon />
            Random name
          </Button>
          <Button type="submit" size="small" variant="secondary" disabled={disabled || taken || draft === robotName}>
            Save
          </Button>
        </div>
        {taken && (
          <p id="robot-name-taken" className="m-0 text-sm text-hazard">
            Another robot in this room is already called {draft.trim()}.
          </p>
        )}
        {error && (
          <p id="robot-name-error" role="alert" className="m-0 text-sm text-hazard">
            {error}
          </p>
        )}
      </form>
    </section>
  );
}
