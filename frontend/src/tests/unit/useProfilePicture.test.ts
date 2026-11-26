import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as profileApi from '../../features/game/api/profileApi';
import { AVATAR_MAP } from '../../features/game/data/avatars';
import { profileAvatar } from '../../features/game/data/profileAvatars';
import { useProfilePicture } from '../../features/game/hooks/useProfilePicture';

vi.mock('../../features/game/api/profileApi', () => ({
  fetchMyProfile: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(profileApi.fetchMyProfile).mockReset();
});

describe('useProfilePicture', () => {
  it('gives the avatar I chose', async () => {
    vi.mocked(profileApi.fetchMyProfile).mockResolvedValue({ favouriteRobot: null, avatarId: 2, bio: null });

    const { result } = renderHook(() => useProfilePicture(true));

    await waitFor(() => expect(result.current).toBe(profileAvatar(2)?.src));
  });

  it('prefers my avatar over my favourite robot', async () => {
    vi.mocked(profileApi.fetchMyProfile).mockResolvedValue({ favouriteRobot: 4, avatarId: 2, bio: null });

    const { result } = renderHook(() => useProfilePicture(true));

    await waitFor(() => expect(result.current).toBe(profileAvatar(2)?.src));
  });

  it('uses my favourite robot when I did not choose an avatar', async () => {
    vi.mocked(profileApi.fetchMyProfile).mockResolvedValue({ favouriteRobot: 4, avatarId: null, bio: null });

    const { result } = renderHook(() => useProfilePicture(true));

    await waitFor(() => expect(result.current).toBe(AVATAR_MAP[4]));
  });

  it('has no picture when I chose neither', async () => {
    vi.mocked(profileApi.fetchMyProfile).mockResolvedValue({ favouriteRobot: null, avatarId: null, bio: 'Hi' });

    const { result } = renderHook(() => useProfilePicture(true));

    await waitFor(() => expect(profileApi.fetchMyProfile).toHaveBeenCalled());
    expect(result.current).toBeUndefined();
  });

  it('does not load anything while disabled', () => {
    const { result } = renderHook(() => useProfilePicture(false));

    expect(profileApi.fetchMyProfile).not.toHaveBeenCalled();
    expect(result.current).toBeUndefined();
  });

  it('loads again each time it is enabled, so a changed picture shows up', async () => {
    vi.mocked(profileApi.fetchMyProfile)
      .mockResolvedValueOnce({ favouriteRobot: null, avatarId: 1, bio: null })
      .mockResolvedValueOnce({ favouriteRobot: null, avatarId: 4, bio: null });
    const { result, rerender } = renderHook(({ enabled }) => useProfilePicture(enabled), { initialProps: { enabled: true } });
    await waitFor(() => expect(result.current).toBe(profileAvatar(1)?.src));

    rerender({ enabled: false });
    expect(result.current).toBeUndefined();
    rerender({ enabled: true });

    await waitFor(() => expect(result.current).toBe(profileAvatar(4)?.src));
  });

  it('quietly shows no picture when the profile cannot be loaded', async () => {
    vi.mocked(profileApi.fetchMyProfile).mockRejectedValue(new Error('offline'));

    const { result } = renderHook(() => useProfilePicture(true));

    await waitFor(() => expect(profileApi.fetchMyProfile).toHaveBeenCalled());
    expect(result.current).toBeUndefined();
  });
});
