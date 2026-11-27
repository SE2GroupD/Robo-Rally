import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../foundation/components/button/Button';
import { deleteAccount } from '../api/deleteAccount';

interface DeleteAccountDialogProps {
  onCancel: () => void;
  onDeleted: () => void;
}

/** US48. Asks the player to confirm before deleting the account for good. */
export function DeleteAccountDialog({ onCancel, onDeleted }: DeleteAccountDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current!;
    const returnFocus = document.activeElement as HTMLElement;
    dialog.showModal();
    return () => {
      dialog.close();
      returnFocus.focus();
    };
  }, []);

  const handleDelete = async () => {
    setError('');
    setPending(true);
    const failure = await deleteAccount();
    if (failure) {
      setError(failure);
      setPending(false);
      return;
    }
    onDeleted();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="delete-account-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onCancel();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-slate-900 p-5 text-text-light ring-1 ring-red-500/40 backdrop:bg-black/75"
    >
      <h2 id="delete-account-title" className="m-0 text-2xl font-black uppercase">
        Delete your account?
      </h2>
      <p className="mt-2 text-sm text-text-muted">This cannot be undone.</p>
      {error && (
        <p role="alert" className="mt-2 text-sm font-bold text-red-500">
          {error}
        </p>
      )}
      <div className="mt-5 flex gap-3">
        <Button variant="secondary" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button
          onClick={handleDelete}
          disabled={pending}
          className="flex-1 border-red-600 bg-red-600 text-white hover:bg-red-500"
        >
          {pending ? 'Deleting...' : 'Delete account'}
        </Button>
      </div>
    </dialog>
  );
}
