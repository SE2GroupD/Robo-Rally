import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../../foundation/components/button/Button';
import { fetchPlayerProfile } from '../../api/profileApi';
import { AVATAR_MAP } from '../../data/avatars';
import { profileAvatar } from '../../data/profileAvatars';
import type { PlayerProfile } from '../../types/PlayerProfile';

interface PlayerProfileDialogProps {
  playerId: string;
  playerName: string;
  onClose: () => void;
}

/** Shows another player's profile, for example when their name is clicked in the lobby. */
export function PlayerProfileDialog({ playerId, playerName, onClose }: PlayerProfileDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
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

  useEffect(() => {
    const controller = new AbortController();
    fetchPlayerProfile(playerId, controller.signal)
      .then((loaded) => {
        if (!controller.signal.aborted) setProfile(loaded);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) {
          setError(failure instanceof Error ? failure.message : 'Could not load this profile. Please try again.');
        }
      });
    return () => controller.abort();
  }, [playerId]);

  const avatar = profileAvatar(profile?.avatarId);
  const robotImage = profile?.favouriteRobot ? AVATAR_MAP[profile.favouriteRobot] : undefined;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="player-profile-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md overflow-clip rounded-2xl bg-linear-to-b from-slate-900 to-slate-950 p-0 text-text-light ring-1 ring-hazard/40 shadow-[0_0_60px_rgba(246,201,69,0.12),0_30px_80px_rgba(0,0,0,0.85)] backdrop:bg-black/75 backdrop:backdrop-blur-sm"
    >
      <div
        aria-hidden="true"
        className="h-1.5 bg-[repeating-linear-gradient(135deg,var(--color-hazard)_0_10px,var(--color-text-dark)_10px_20px)] opacity-80"
      />
      <div className="flex flex-col gap-5 p-5 sm:p-6">
        <header className="flex items-center gap-4">
          {avatar ? (
            <img
              src={avatar.src}
              alt={`${avatar.label} avatar`}
              className="h-16 w-16 shrink-0 rounded-xl bg-black/40 p-1.5 object-contain ring-1 ring-white/10"
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-black/40 text-lg font-bold text-text-muted ring-1 ring-white/10"
            >
              ?
            </div>
          )}
          <div className="min-w-0">
            <p className="m-0 text-xs font-black uppercase tracking-[0.25em] text-hazard">Pilot profile</p>
            <h2 id="player-profile-title" className="m-0 mt-1 truncate text-2xl font-black uppercase tracking-wide">
              {playerName}
            </h2>
          </div>
        </header>

        {error ? (
          <p className="m-0 rounded border border-hazard/40 bg-hazard/10 p-3 text-sm text-hazard" role="alert">
            {error}
          </p>
        ) : !profile ? (
          <p className="m-0 text-sm text-text-muted">Loading profile…</p>
        ) : (
          <dl className="m-0 flex flex-col gap-4">
            <div>
              <dt className="text-xs font-bold uppercase tracking-wider text-text-muted">Favourite robot</dt>
              <dd className="m-0 mt-1 flex items-center gap-3">
                {robotImage ? (
                  <>
                    <img
                      src={robotImage}
                      alt={`Robot ${profile.favouriteRobot}`}
                      className="h-12 w-12 rounded-lg bg-black/40 p-1 object-contain"
                    />
                    <span className="text-sm">Robot {profile.favouriteRobot}</span>
                  </>
                ) : (
                  <span className="text-sm text-text-muted">Not chosen yet</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase tracking-wider text-text-muted">Bio</dt>
              <dd className="m-0 mt-1 whitespace-pre-wrap break-words text-sm">
                {profile.bio ? profile.bio : <span className="text-text-muted">No bio yet</span>}
              </dd>
            </div>
          </dl>
        )}

        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
    </dialog>
  );
}
