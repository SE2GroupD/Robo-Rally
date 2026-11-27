import { neon } from '../lib/neon';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

/** US48. Asks our backend to delete the account. Returns a message to show, or null when it is gone. */
export async function deleteAccount(): Promise<string | null> {
  if (!API_BASE_URL) return 'Account deletion is unavailable. Please try again later.';
  try {
    const token = (await neon.getSession()).data?.session?.token;
    if (!token) return 'Your session has expired. Please log in again.';

    const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/account`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (response.ok) return null;
    console.error('Account deletion failed:', response.status);
    return 'Unable to delete your account. Please try again.';
  } catch (error) {
    console.error('Account deletion failed:', error);
    return 'Unable to reach the server. Please try again.';
  }
}
