import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchMyProfile, saveMyProfile } from '../api/profileApi';
import type { PlayerProfile } from '../types/PlayerProfile';

/** Loads the signed-in player's profile and saves it when they confirm. */
export function useMyProfile() {
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [loadError, setLoadError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saved, setSaved] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    fetchMyProfile(controller.signal)
      .then((loaded) => {
        if (!controller.signal.aborted) setProfile(loaded);
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof Error ? error.message : 'Could not load your profile. Please try again.');
        }
      });
    return () => {
      mounted.current = false;
      controller.abort();
    };
  }, []);

  const save = useCallback(async (draft: PlayerProfile) => {
    setIsSaving(true);
    setSaveError('');
    setSaved(false);
    try {
      const stored = await saveMyProfile(draft);
      if (!mounted.current) return;
      setProfile(stored);
      setSaved(true);
    } catch (error) {
      if (mounted.current) {
        setSaveError(error instanceof Error ? error.message : 'Could not save your profile. Please try again.');
      }
    } finally {
      if (mounted.current) setIsSaving(false);
    }
  }, []);

  /** Hides the last saved or error message, for example once the player edits again. */
  const dismissMessages = useCallback(() => {
    setSaved(false);
    setSaveError('');
  }, []);

  return { profile, loadError, isSaving, saveError, saved, save, dismissMessages };
}
