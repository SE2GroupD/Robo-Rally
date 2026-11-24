import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as profileApi from '../../features/game/api/profileApi';
import { profileAvatar } from '../../features/game/data/profileAvatars';
import { useProfileAvatar } from '../../features/game/hooks/useProfileAvatar';

vi.mock('../../features/game/api/profileApi', () => ({
  fetchMyProfile: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(profileApi.fetchMyProfile).mockReset();
});

describe('useProfileAvatar', () => {
  it('gives the picture I chose', async () => {
    vi.mocked(profileApi.fetchMyProfile).mockResolvedValue({ favouriteRobot: null, avatarId: 2, bio: null });

    const { result } = renderHook(() => useProfileAvatar(true));

    await waitFor(() => expect(result.current).toBe(profileAvatar(2)?.src));
  });

  it('has no picture when I did not choose one', async () => {
    vi.mocked(profileApi.fetchMyProfile).mockResolvedValue({ favouriteRobot: null, avatarId: null, bio: null });

    const { result } = renderHook(() => useProfileAvatar(true));

    await waitFor(() => expect(profileApi.fetchMyProfile).toHaveBeenCalled());
    expect(result.current).toBeUndefined();
  });

  it('does not load anything while disabled', () => {
    const { result } = renderHook(() => useProfileAvatar(false));

    expect(profileApi.fetchMyProfile).not.toHaveBeenCalled();
    expect(result.current).toBeUndefined();
  });

  it('loads again each time it is enabled, so a changed avatar shows up', async () => {
    vi.mocked(profileApi.fetchMyProfile)
      .mockResolvedValueOnce({ favouriteRobot: null, avatarId: 1, bio: null })
      .mockResolvedValueOnce({ favouriteRobot: null, avatarId: 4, bio: null });
    const { result, rerender } = renderHook(({ enabled }) => useProfileAvatar(enabled), { initialProps: { enabled: true } });
    await waitFor(() => expect(result.current).toBe(profileAvatar(1)?.src));

    rerender({ enabled: false });
    expect(result.current).toBeUndefined();
    rerender({ enabled: true });

    await waitFor(() => expect(result.current).toBe(profileAvatar(4)?.src));
  });

  it('quietly shows no picture when the profile cannot be loaded', async () => {
    vi.mocked(profileApi.fetchMyProfile).mockRejectedValue(new Error('offline'));

    const { result } = renderHook(() => useProfileAvatar(true));

    await waitFor(() => expect(profileApi.fetchMyProfile).toHaveBeenCalled());
    expect(result.current).toBeUndefined();
  });
});
