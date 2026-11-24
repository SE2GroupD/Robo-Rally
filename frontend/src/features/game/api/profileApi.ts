import { API_BASE_URL, getValidToken } from './apiClient';
import { EMPTY_PROFILE, type PlayerProfile } from '../types/PlayerProfile';

/** The server refused the profile; the message says why, for example a bio that is too long. */
export class ProfileRejectedError extends Error {}

const baseUrl = () => {
  if (!API_BASE_URL) throw new Error('Profile service is unavailable. Please try again later.');
  return `${API_BASE_URL.replace(/\/$/, '')}/profile`;
};

function readProfile(body: unknown): PlayerProfile {
  const value = (body ?? {}) as Partial<PlayerProfile>;
  return {
    favouriteRobot: Number.isInteger(value.favouriteRobot) ? (value.favouriteRobot as number) : null,
    avatarId: Number.isInteger(value.avatarId) ? (value.avatarId as number) : null,
    bio: typeof value.bio === 'string' && value.bio !== '' ? value.bio : EMPTY_PROFILE.bio,
  };
}

async function request(path: string, init: RequestInit = {}, signal?: AbortSignal) {
  const token = await getValidToken();
  return fetch(`${baseUrl()}${path}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` }, signal });
}

/** The signed-in player's own profile. */
export async function fetchMyProfile(signal?: AbortSignal): Promise<PlayerProfile> {
  const response = await request('', {}, signal);
  if (!response.ok) throw new Error('Could not load your profile. Please try again.');
  return readProfile(await response.json());
}

/** Another player's profile, for example from the lobby. */
export async function fetchPlayerProfile(playerId: string, signal?: AbortSignal): Promise<PlayerProfile> {
  const response = await request(`/${encodeURIComponent(playerId)}`, {}, signal);
  if (!response.ok) throw new Error('Could not load this profile. Please try again.');
  return readProfile(await response.json());
}

/** Saves the whole profile. A field set to null is cleared. */
export async function saveMyProfile(profile: PlayerProfile): Promise<PlayerProfile> {
  const response = await request('', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile),
  });
  if (response.status === 400) {
    const body = await response.json().catch(() => null);
    throw new ProfileRejectedError(typeof body?.message === 'string' ? body.message : 'The profile was not accepted.');
  }
  if (!response.ok) throw new Error('Could not save your profile. Please try again.');
  return readProfile(await response.json());
}
