import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../../../foundation/components/button/Button';
import { cn } from '../../../../../utils/cn';
import type { JoinedRoom, KickReason } from '../../../api/roomApi';
import { AVATAR_MAP } from '../../../data/avatars';
import { KICK_REASON_OPTIONS } from '../../../data/kickReasons';
import { tileClasses } from '../lobby/tileClasses';

interface KickPlayerDialogProps {
  player: JoinedRoom['players'][number];
  onConfirm: (reason: KickReason | null) => void;
  onCancel: () => void;
}

/** Asks the host to confirm a kick; picking a reason is optional, and picking it again clears it. */
export function KickPlayerDialog({ player, onConfirm, onCancel }: KickPlayerDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState<KickReason | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current!;
    const returnFocus = document.activeElement as HTMLElement;
    dialog.showModal();
    return () => {
      dialog.close();
      returnFocus.focus();
    };
  }, []);

  const avatar = player.avatarId ? AVATAR_MAP[player.avatarId] : undefined;
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="kick-player-title"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      className="kick-player-dialog m-auto w-[calc(100%-2rem)] max-w-md overflow-clip rounded-2xl bg-linear-to-b from-slate-900 to-slate-950 p-0 text-text-light ring-1 ring-robot-orange/40 shadow-[0_0_60px_rgba(231,111,40,0.18),0_30px_80px_rgba(0,0,0,0.85)] backdrop:bg-black/75 backdrop:backdrop-blur-sm"
    >
      <div
        aria-hidden="true"
        className="h-1.5 bg-[repeating-linear-gradient(135deg,var(--color-hazard)_0_10px,var(--color-text-dark)_10px_20px)] opacity-80"
      />
      <div className="flex flex-col gap-5 p-5 sm:p-6">
        <header className="flex items-center gap-4">
          {avatar ? (
            <img
              src={avatar}
              alt=""
              className="h-14 w-14 shrink-0 rounded-xl bg-black/40 p-1.5 object-contain ring-1 ring-white/10"
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-black/40 text-lg font-bold text-text-muted ring-1 ring-white/10"
            >
              ?
            </div>
          )}
          <div className="min-w-0">
            <p className="m-0 text-xs font-black uppercase tracking-[0.25em] text-robot-orange">Remove pilot</p>
            <h2 id="kick-player-title" className="m-0 mt-1 truncate text-2xl font-black uppercase tracking-wide">
              Kick {player.playerName}?
            </h2>
            {player.robotName && (
              <p className="m-0 truncate font-mono text-sm font-bold tracking-wide text-hazard">{player.robotName}</p>
            )}
          </div>
        </header>

        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-2 p-0 text-sm text-text-muted">Tell them why (optional)</legend>
          <div className="grid grid-cols-2 gap-2">
            {KICK_REASON_OPTIONS.map((option) => {
              const selected = reason === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setReason(selected ? null : option.id)}
                  className={cn('px-3 py-2.5 text-sm font-bold', tileClasses(selected))}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </fieldset>

        <p className="m-0 text-xs text-text-muted">
          Their robot and start tile become free. They can join again with the room code.
        </p>

        <div className="flex flex-col-reverse gap-3 sm:flex-row">
          <Button variant="secondary" onClick={onCancel} className="sm:w-32">
            Cancel
          </Button>
          <Button
            onClick={() => onConfirm(reason)}
            className={cn(
              'flex-1 border-robot-orange bg-robot-orange uppercase tracking-[0.15em] text-text-light shadow-[0_0_22px_rgba(231,111,40,0.4)]',
              'hover:bg-[#f2833f] focus-visible:bg-[#f2833f] active:border-robot-orange active:bg-[#c95d1f]',
            )}
          >
            Kick player
          </Button>
        </div>
      </div>
    </dialog>
  );
}
