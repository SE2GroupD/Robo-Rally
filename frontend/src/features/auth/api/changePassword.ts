import { neon } from '../lib/neon';

export async function changePassword(currentPassword: string, newPassword: string) {
  try {
    const { error } = await neon.changePassword({ currentPassword, newPassword, revokeOtherSessions: false });
    if (!error) return null;
    // Never display provider messages: they may contain sensitive request data.
    if (error.status === 401 || error.code === 'SESSION_EXPIRED' || error.code === 'UNAUTHORIZED') {
      return 'Your session has expired. Please log in again.';
    }
    switch (error.code) {
      case 'INVALID_PASSWORD':
        return 'The current password is incorrect.';
      case 'PASSWORD_TOO_SHORT':
      case 'PASSWORD_TOO_LONG':
      case 'PASSWORD_COMPROMISED':
      case 'PASSWORD_TOO_WEAK':
        return 'The new password does not meet the account password rules. Please choose another password.';
      default:
        return 'Unable to change your password. Please try again.';
    }
  } catch {
    return 'Unable to reach the authentication service. Please try again.';
  }
}
