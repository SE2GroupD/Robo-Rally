import { useState } from 'react';
import { Button } from '../../../../../foundation/components/button/Button';

interface RobotNameProps {
  robotName: string;
  error: string;
  disabled?: boolean;
  onSave: (robotName: string) => void;
}

export function RobotName({ robotName, error, disabled = false, onSave }: RobotNameProps) {
  const [draft, setDraft] = useState(robotName);

  return (
    <section className="rounded border border-metal-light p-4">
      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(draft);
        }}
      >
        <label htmlFor="robot-name" className="text-lg font-bold">
          Robot name
        </label>
        <div className="flex gap-2">
          <input
            id="robot-name"
            value={draft}
            disabled={disabled}
            onChange={(event) => setDraft(event.target.value)}
            aria-describedby={error ? 'robot-name-error' : undefined}
            className="min-w-0 flex-1 rounded border border-metal-light bg-slate-900 px-3 py-2 text-white"
          />
          <Button type="submit" size="small" variant="secondary" disabled={disabled || draft === robotName}>
            Save
          </Button>
        </div>
        {error && (
          <p id="robot-name-error" role="alert" className="m-0 text-sm text-hazard">
            {error}
          </p>
        )}
      </form>
    </section>
  );
}
