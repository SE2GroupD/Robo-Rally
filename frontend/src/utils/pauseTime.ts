/** Formats a remaining duration in seconds as MM:SS, HH:MM:SS, or Xd HH:MM:SS. */
export function formatPauseCountdown(remainingSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(remainingSeconds));
  const days = Math.floor(safeSeconds / 86_400);
  const hours = Math.floor((safeSeconds % 86_400) / 3600);
  const mins = Math.floor((safeSeconds % 3600) / 60);
  const secs = safeSeconds % 60;
  const hhmmss = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  if (days > 0) return `${days}d ${hhmmss}`;
  if (hours > 0) return hhmmss;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/** Formats a scheduled resume timestamp for display (HH:MM today, or Mon D, HH:MM on another day). */
export function formatScheduledResume(epochMs?: number | null): string {
  if (!epochMs) return '';
  const target = new Date(epochMs);
  const today = new Date();
  const sameDay =
    target.getFullYear() === today.getFullYear() &&
    target.getMonth() === today.getMonth() &&
    target.getDate() === today.getDate();
  if (sameDay) {
    return target.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return target.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Whole remaining seconds until a target epoch timestamp, clamped to 0. */
export function getRemainingPauseSeconds(targetEpochMs: number | null | undefined, now: number, defaultSeconds = 0): number {
  if (!targetEpochMs) return defaultSeconds;
  return Math.max(0, Math.ceil((targetEpochMs - now) / 1000));
}
