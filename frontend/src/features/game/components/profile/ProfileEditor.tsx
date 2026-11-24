import { useState } from 'react';
import { Button } from '../../../../foundation/components/button/Button';
import { cn } from '../../../../utils/cn';
import { AVATAR_MAP } from '../../data/avatars';
import { PROFILE_AVATARS } from '../../data/profileAvatars';
import { MAX_BIO_LENGTH, ROBOT_COUNT, type PlayerProfile } from '../../types/PlayerProfile';

interface ProfileEditorProps {
  username: string;
  profile: PlayerProfile;
  isSaving: boolean;
  /** Why the last save was refused or failed. */
  saveError: string;
  /** True right after the server confirmed the save. */
  saved: boolean;
  onSave: (profile: PlayerProfile) => void;
  /** Called on every edit, so the page can hide an old confirmation. */
  onEdit: () => void;
}

const choiceClasses = (selected: boolean) =>
  cn(
    'flex cursor-pointer items-center justify-center rounded-lg bg-black/40 p-1.5 ring-1 ring-white/10',
    'transition-[box-shadow,background-color] duration-200 hover:bg-white/10',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard',
    selected && 'bg-hazard/10 ring-2 ring-hazard',
  );

function ClearButton({ label, disabled, onClick }: { label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="cursor-pointer text-xs font-bold uppercase tracking-wider text-metal-light underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:text-metal-dark disabled:no-underline"
    >
      {label}
    </button>
  );
}

export function ProfileEditor({ username, profile, isSaving, saveError, saved, onSave, onEdit }: ProfileEditorProps) {
  const [robot, setRobot] = useState(profile.favouriteRobot);
  const [avatar, setAvatar] = useState(profile.avatarId);
  const [bio, setBio] = useState(profile.bio ?? '');
  const [bioError, setBioError] = useState('');

  const changed = robot !== profile.favouriteRobot || avatar !== profile.avatarId || bio !== (profile.bio ?? '');

  function edit<T>(setter: (value: T) => void, value: T) {
    setter(value);
    setBioError('');
    onEdit();
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (bio.length > MAX_BIO_LENGTH) {
      setBioError(`The bio can have at most ${MAX_BIO_LENGTH} characters. Yours has ${bio.length}.`);
      return;
    }
    onSave({ favouriteRobot: robot, avatarId: avatar, bio: bio.trim() === '' ? null : bio });
  }

  return (
    <form className="flex flex-col gap-6" onSubmit={submit}>
      <div>
        <span className="text-xs font-bold uppercase tracking-wider text-text-muted">Username</span>
        <p className="m-0 text-xl font-black text-white">{username}</p>
      </div>

      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <div className="flex items-center justify-between gap-3">
          <legend className="float-left p-0 text-sm font-bold uppercase tracking-wider text-hazard">Favourite robot</legend>
          <ClearButton label="Clear robot" disabled={robot === null} onClick={() => edit(setRobot, null)} />
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {Array.from({ length: ROBOT_COUNT }, (_, index) => index + 1).map((id) => (
            <button
              key={id}
              type="button"
              aria-label={`Robot ${id}`}
              aria-pressed={robot === id}
              onClick={() => edit(setRobot, id)}
              className={choiceClasses(robot === id)}
            >
              <img src={AVATAR_MAP[id]} alt="" className="h-14 w-14 object-contain" />
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <div className="flex items-center justify-between gap-3">
          <legend className="float-left p-0 text-sm font-bold uppercase tracking-wider text-hazard">Avatar</legend>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-9">
          <button
            type="button"
            aria-label="No avatar"
            aria-pressed={avatar === null}
            onClick={() => edit(setAvatar, null)}
            className={cn(choiceClasses(avatar === null), 'flex-col gap-0.5')}
          >
            <svg viewBox="0 0 48 48" className="h-10 w-10 text-metal-light" aria-hidden="true">
              <circle cx="24" cy="24" r="19" fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray="5 4" />
              <path d="M11 37 L37 11" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
            <span className="text-[0.6rem] font-bold uppercase tracking-wider text-metal-light">None</span>
          </button>
          {PROFILE_AVATARS.map(({ id, label, src }) => (
            <button
              key={id}
              type="button"
              aria-label={`Avatar ${label}`}
              aria-pressed={avatar === id}
              onClick={() => edit(setAvatar, id)}
              className={choiceClasses(avatar === id)}
            >
              <img src={src} alt="" className="h-12 w-12 object-contain" />
            </button>
          ))}
        </div>
        <p className="m-0 text-xs text-text-muted">
          {avatar === null
            ? 'No avatar chosen: your favourite robot is shown instead.'
            : 'Choose "None" to show your favourite robot instead.'}
        </p>
      </fieldset>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="profile-bio" className="text-sm font-bold uppercase tracking-wider text-hazard">
            Bio
          </label>
          <ClearButton label="Clear bio" disabled={bio === ''} onClick={() => edit(setBio, '')} />
        </div>
        <textarea
          id="profile-bio"
          rows={4}
          value={bio}
          onChange={(event) => edit(setBio, event.target.value)}
          placeholder="Tell other pilots something about you"
          aria-describedby="profile-bio-count"
          className="w-full resize-y rounded border-2 border-metal-dark bg-black/40 p-3 text-white focus-visible:outline-2 focus-visible:outline-hazard"
        />
        <span
          id="profile-bio-count"
          className={cn('self-end text-xs tabular-nums', bio.length > MAX_BIO_LENGTH ? 'text-robot-orange' : 'text-text-muted')}
        >
          {bio.length} / {MAX_BIO_LENGTH}
        </span>
        {bioError && (
          <p className="m-0 text-sm text-robot-orange" role="alert">
            {bioError}
          </p>
        )}
      </div>

      {saveError && (
        <p className="m-0 rounded border border-hazard/40 bg-hazard/10 p-3 text-sm text-hazard" role="alert">
          {saveError}
        </p>
      )}
      {saved && (
        <output className="m-0 block rounded border border-emerald-400/40 bg-emerald-500/10 p-3 text-sm text-emerald-300">
          Profile saved.
        </output>
      )}

      <Button disabled={!changed || isSaving} size="large" type="submit">
        {isSaving ? 'Saving…' : 'Save changes'}
      </Button>
    </form>
  );
}
