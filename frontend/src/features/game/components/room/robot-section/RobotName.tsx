import { useState } from 'react';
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

  async function pickRandomName() {
    const suggestion = await onSuggest();
    if (suggestion) setDraft(suggestion);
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
        <img src={AVATAR_MAP[avatarId]} alt="" className="h-14 w-14 rounded-lg bg-black/40 p-1" />
        <div className="min-w-0">
          <p className="m-0 text-[10px] font-bold uppercase tracking-[0.2em] text-metal">Unit designation</p>
          <p className="m-0 truncate font-mono text-2xl font-black tracking-wide text-hazard drop-shadow-[0_0_6px_rgba(246,201,69,0.45)]">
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
              onChange={(event) => setDraft(event.target.value)}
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
