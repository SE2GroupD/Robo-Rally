import { useEffect, useState } from 'react';
import { fetchMyProfile } from '../api/profileApi';
import { profileAvatar } from '../data/profileAvatars';

/**
 * The picture the signed-in player chose for their profile, or undefined when they have none yet.
 * It loads again every time `enabled` becomes true, so a change made on the profile page shows up.
 */
export function useProfileAvatar(enabled: boolean): string | undefined {
  const [avatarId, setAvatarId] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    fetchMyProfile(controller.signal)
      .then((profile) => {
        if (!controller.signal.aborted) setAvatarId(profile.avatarId);
      })
      .catch(() => {
        // The circle simply shows the player's first letter when the picture cannot be loaded.
      });
    return () => {
      controller.abort();
      setAvatarId(null);
    };
  }, [enabled]);

  return profileAvatar(avatarId)?.src;
}
