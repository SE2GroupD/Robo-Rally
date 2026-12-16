import { useEffect, useRef } from 'react';
import { Button } from '../../../../../foundation/components/button/Button';

interface StartConfirmationDialogProps {
  onCancel: () => void;
  onConfirm: () => void;
}

export function StartConfirmationDialog({ onCancel, onConfirm }: StartConfirmationDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current!;
    const trigger = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      dialog.close();
      trigger?.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="confirm-start-message"
      onCancel={onCancel}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl bg-slate-950 p-6 text-text-light ring-1 ring-robot-orange/40 backdrop:bg-black/75"
    >
      <p id="confirm-start-message" className="m-0 text-lg font-bold">
        Are you sure you want to start the game now? Not all players have selected a robot and a start tile.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Button variant="secondary" onClick={onCancel}>
          Cancel, don't start yet
        </Button>
        <Button onClick={onConfirm}>Yes, start the game</Button>
      </div>
    </dialog>
  );
}
