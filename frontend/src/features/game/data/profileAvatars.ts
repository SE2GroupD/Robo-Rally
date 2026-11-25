import { AVATAR_COUNT } from '../types/PlayerProfile';
import profile1 from '../../../assets/profile-avatars/profile1.svg';
import profile2 from '../../../assets/profile-avatars/profile2.svg';
import profile3 from '../../../assets/profile-avatars/profile3.svg';
import profile4 from '../../../assets/profile-avatars/profile4.svg';
import profile5 from '../../../assets/profile-avatars/profile5.svg';
import profile6 from '../../../assets/profile-avatars/profile6.svg';
import profile7 from '../../../assets/profile-avatars/profile7.svg';
import profile8 from '../../../assets/profile-avatars/profile8.svg';

/** The preset pictures a player can choose from, numbered like the server's avatar choice. */
export const PROFILE_AVATARS: { id: number; label: string; src: string }[] = [
  { id: 1, label: 'Star', src: profile1 },
  { id: 2, label: 'Rocket', src: profile2 },
  { id: 3, label: 'Gear', src: profile3 },
  { id: 4, label: 'Bolt', src: profile4 },
  { id: 5, label: 'Shield', src: profile5 },
  { id: 6, label: 'Flag', src: profile6 },
  { id: 7, label: 'Wrench', src: profile7 },
  { id: 8, label: 'Planet', src: profile8 },
];

/** The picture for a saved avatar number, or undefined when none is chosen or the number is unknown. */
export function profileAvatar(id: number | null | undefined) {
  return PROFILE_AVATARS.find((avatar) => avatar.id === id);
}

if (PROFILE_AVATARS.length !== AVATAR_COUNT) {
  throw new Error('The preset avatars must match AVATAR_COUNT.');
}
