import type { KickReason } from '../api/roomApi';

/** The reasons a host can pick from, with what the kicked player reads. */
export const KICK_REASON_OPTIONS: { id: KickReason; label: string; message: string }[] = [
  { id: 'INACTIVE', label: 'Inactive', message: 'You were inactive for too long.' },
  { id: 'NOT_READY', label: 'Not ready', message: 'You were not ready in time.' },
  { id: 'INAPPROPRIATE_NAME', label: 'Inappropriate name', message: 'Your name was not appropriate.' },
  { id: 'OTHER', label: 'Other', message: 'The host had another reason.' },
];

export function kickReasonMessage(reason: KickReason | null) {
  return KICK_REASON_OPTIONS.find((option) => option.id === reason)?.message ?? 'The host did not give a reason.';
}
