import { useRef, useState } from 'react';
import { Button } from '../../../../../foundation/components/button/Button';
import { AVATAR_MAP } from '../../../data/avatars';
import { RANDOM_ROBOT_NAMES } from '../../../data/robotNames';
import { cn } from '../../../../../utils/cn';

const MAX_LENGTH = 20;

function shuffle(names: string[]): string[] {
  const deck = [...names];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

interface RobotNameProps {
  robotName: string;
  avatarId: number | null;
  /** Names other robots in the room already use. */
  takenNames: string[];
  error: string;
  disabled?: boolean;
  onSave: (robotName: string) => void;
}

export function RobotName({ robotName, avatarId, takenNames, error, disabled = false, onSave }: RobotNameProps) {
  const [draft, setDraft] = useState(robotName);
  const [savedName, setSavedName] = useState(robotName);
  const [firstName] = useState(robotName);
  const unseenNames = useRef<string[]>([]);
  // A newly saved name replaces the draft.
  if (robotName !== savedName) {
    setSavedName(robotName);
    setDraft(robotName);
  }
  const isTaken = (name: string) => takenNames.some((taken) => taken.toLowerCase() === name.trim().toLowerCase());
  const taken = isTaken(draft);
  const avatar = avatarId === null ? undefined : AVATAR_MAP[avatarId];
  const locked = disabled || !avatar;
  const length = draft.trim().length;

  function pickRandomName() {
    const available = (names: string[]) => names.filter((name) => name !== draft && !isTaken(name));
    // Deal names from a shuffled deck so none repeats until every name has been shown.
    const deck = available(unseenNames.current);
    const [next, ...rest] = deck.length > 0 ? deck : shuffle(available(RANDOM_ROBOT_NAMES));
    unseenNames.current = rest;
    setDraft(next);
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
      {!avatar && <p className="m-0 mb-2 text-sm text-text-muted">Pick a robot above first, then give it a name.</p>}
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
              disabled={locked}
              onChange={(event) => setDraft(event.target.value)}
              aria-invalid={taken}
              aria-describedby={cn(error && 'robot-name-error', taken && 'robot-name-taken', 'robot-name-count')}
              className="w-full rounded border border-metal-light bg-slate-900 px-3 py-2 pr-14 text-white disabled:opacity-50"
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
            disabled={locked}
            onClick={pickRandomName}
          >
            🎲
          </Button>
          <Button type="submit" size="small" variant="secondary" disabled={locked || taken || draft === robotName}>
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
