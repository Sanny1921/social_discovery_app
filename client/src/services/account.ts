import { API_BASE_URL, getApiBaseUrl } from '../config/api';
import { getAccessToken } from '../utils/storage';

/**
 * Deletes the signed-in account and everything attached to it. The server
 * requires the explicit DELETE confirmation so a stray tap cannot do this.
 */
export async function deleteAccount(): Promise<void> {
  const token = await getAccessToken();
  if (!token) throw new Error('Sign in again to delete your account.');
  const response = await fetch(`${API_BASE_URL}/profile/account`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirm: 'DELETE' }),
  });
  let body: any = null;
  try { body = await response.json(); } catch { /* non-JSON error page */ }
  if (!response.ok || !body?.success) {
    throw new Error(body?.message || 'Your account could not be deleted. Please try again.');
  }
}

/** Public deletion page served by the API host. Used for the Play listing link. */
export function deletionRequestUrl(): string {
  const api = getApiBaseUrl();
  return api ? `${api.replace(/\/api\/?$/, '')}/delete-account` : '';
}
