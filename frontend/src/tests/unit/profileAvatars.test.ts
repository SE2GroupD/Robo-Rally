import { PROFILE_AVATARS, profileAvatar } from '../../features/game/data/profileAvatars';
import { AVATAR_COUNT } from '../../features/game/types/PlayerProfile';

describe('profile avatars', () => {
  it('offers the preset pictures the server accepts, numbered from 1', () => {
    expect(PROFILE_AVATARS.map((avatar) => avatar.id)).toEqual(Array.from({ length: AVATAR_COUNT }, (_, i) => i + 1));
    for (const avatar of PROFILE_AVATARS) {
      expect(avatar.src).toBeTruthy();
      expect(avatar.label).toBeTruthy();
    }
  });

  it('finds a picture by its number', () => {
    expect(profileAvatar(2)?.label).toBe('Rocket');
  });

  it('has no picture for an empty or unknown number', () => {
    expect(profileAvatar(null)).toBeUndefined();
    expect(profileAvatar(undefined)).toBeUndefined();
    expect(profileAvatar(99)).toBeUndefined();
  });
});
