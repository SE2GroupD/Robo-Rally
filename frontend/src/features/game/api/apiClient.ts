import { createAuthClient } from '@neondatabase/neon-js/auth';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;
const authClient = createAuthClient(import.meta.env.VITE_NEON_AUTH_URL);

// Helper function to extract the token safely
export async function getValidToken(): Promise<string> {
  const sessionResponse = await authClient.getSession();

  // We rely strictly on the defined TypeScript schema now
  const token = sessionResponse.data?.session?.token;

  if (!token) {
    console.error('Auth token is missing! Session payload:', sessionResponse);
    throw new Error('User is not authenticated or token is missing');
  }

  return token;
}
