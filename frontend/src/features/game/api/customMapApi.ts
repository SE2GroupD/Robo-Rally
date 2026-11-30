import { API_BASE_URL, getValidToken } from './apiClient';
import type { MapLayoutData } from '../types/MapLayout';

const base = `${API_BASE_URL?.replace(/\/$/, '')}/custom-maps`;

async function message(response: Response, fallback: string) {
  try {
    const body = (await response.json()) as { detail?: string; message?: string; error?: string };
    return body.detail || body.message || body.error || fallback;
  } catch {
    return fallback;
  }
}

async function authorized(url: string, init: RequestInit = {}) {
  const token = await getValidToken();
  return fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
}

export async function fetchCustomMaps(signal?: AbortSignal): Promise<MapLayoutData[]> {
  const response = await authorized(base, { signal });
  if (!response.ok) throw new Error(await message(response, 'Could not load your maps.'));
  return response.json();
}

export async function uploadCustomMap(file: File): Promise<MapLayoutData> {
  if (!file.name.toLowerCase().endsWith('.json')) throw new Error('Choose a JSON file.');
  if (file.size > 1_000_000) throw new Error('Map files must be no larger than 1 MB.');
  const response = await authorized(base, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: await file.text(),
  });
  if (!response.ok) throw new Error(await message(response, 'Could not upload this map.'));
  return response.json();
}

export async function deleteCustomMap(mapId: string): Promise<void> {
  const response = await authorized(`${base}/${encodeURIComponent(mapId)}`, { method: 'DELETE' });
  if (!response.ok) throw new Error(await message(response, 'Could not delete this map.'));
}

async function download(url: string) {
  const response = await authorized(url);
  if (!response.ok) throw new Error(await message(response, 'Could not download this file.'));
  const disposition = response.headers.get('content-disposition') || '';
  const filename = disposition.match(/filename\*?=(?:UTF-8''|")?([^";]+)/i)?.[1] || 'custom-map.json';
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(await response.blob());
  anchor.download = decodeURIComponent(filename.replace(/"/g, ''));
  anchor.click();
  URL.revokeObjectURL(anchor.href);
}

export const downloadCustomMapTemplate = () => download(`${base}/template`);
export const downloadCustomMap = (mapId: string) => download(`${base}/${encodeURIComponent(mapId)}/download`);
