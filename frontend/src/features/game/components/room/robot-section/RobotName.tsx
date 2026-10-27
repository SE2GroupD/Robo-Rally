import { useState } from 'react';
import { Button } from '../../../../../foundation/components/button/Button';
import { AVATAR_MAP } from '../../../data/avatars';
import { cn } from '../../../../../utils/cn';

const MAX_LENGTH = 20;

interface RobotNameProps {
  robotName: string;
  avatarId: number | null;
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
  const avatar = avatarId === null ? undefined : AVATAR_MAP[avatarId];
  const length = draft.trim().length;

  async function pickRandomName() {
    const suggestion = await onSuggest();
    if (suggestion) setDraft(suggestion);
  }

  return (
    <section className="rounded border border-metal-light p-4">
      <h2 className="mb-3 mt-0 text-lg font-bold">Name your robot</h2>
      {/* Remounting on each new name replays the glow once. */}
      <div
        key={robotName}
        data-testid="robot-nameplate"
        className={cn(
          'mb-3 flex items-center gap-3 rounded-lg border-2 border-metal-dark bg-linear-to-b from-slate-700/60 to-slate-900/80 p-3',
          'shadow-[inset_0_2px_0_rgba(255,255,255,0.08)]',
          robotName !== firstName && 'robot-nameplate-saved',
        )}
      >
        {avatar ? (
          <img src={avatar} alt="" className="h-14 w-14 rounded border border-metal-light bg-slate-800 p-1" />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-14 w-14 items-center justify-center rounded border border-dashed border-metal-light text-2xl text-text-muted"
          >
            ?
          </span>
        )}
        <div className="min-w-0">
          <p className="m-0 text-[10px] font-bold uppercase tracking-[0.2em] text-metal">Unit designation</p>
          <p className="m-0 truncate font-mono text-2xl font-black tracking-wide text-hazard drop-shadow-[0_0_6px_rgba(246,201,69,0.45)]">
            {robotName}
          </p>
        </div>
      </div>
      {!avatar ? (
        <p className="m-0 rounded border border-dashed border-metal-dark px-3 py-2 text-sm text-text-muted">
          Pick a robot above to rename it. Until then it is called {robotName}.
        </p>
      ) : (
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
                className="w-full rounded border border-metal-light bg-slate-900 px-3 py-2 pr-14 text-white"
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
              aria-label="Pick a random name"
              title="Pick a random name"
              disabled={disabled}
              onClick={pickRandomName}
            >
              🎲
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
      )}
    </section>
  );
}
