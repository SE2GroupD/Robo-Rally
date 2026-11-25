import { useEffect, useState } from 'react';
import { fetchMyProfile } from '../api/profileApi';
import { AVATAR_MAP } from '../data/avatars';
import { profileAvatar } from '../data/profileAvatars';
import type { PlayerProfile } from '../types/PlayerProfile';

/** The avatar the player chose, else their favourite robot, else nothing. */
function pictureOf(profile: PlayerProfile | null): string | undefined {
  if (!profile) return undefined;
  return profileAvatar(profile.avatarId)?.src ?? (profile.favouriteRobot ? AVATAR_MAP[profile.favouriteRobot] : undefined);
}

/**
 * The picture that stands for the signed-in player: their avatar, else their favourite robot,
 * or undefined when they chose neither. It loads again every time `enabled` becomes true,
 * so a change made on the profile page shows up.
 */
export function useProfilePicture(enabled: boolean): string | undefined {
  const [profile, setProfile] = useState<PlayerProfile | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    fetchMyProfile(controller.signal)
      .then((loaded) => {
        if (!controller.signal.aborted) setProfile(loaded);
      })
      .catch(() => {
        // The circle simply shows the player's first letter when the picture cannot be loaded.
      });
    return () => {
      controller.abort();
      setProfile(null);
    };
  }, [enabled]);

  return pictureOf(profile);
}
