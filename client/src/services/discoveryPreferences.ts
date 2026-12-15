import { getApiBaseUrl } from '../config/api';
import { getAccessToken } from '../utils/storage';

export type DiscoveryPreferences = { profileVisible: boolean; discoveryRadiusKm: number };

export async function getDiscoveryPreferences(updates?: Partial<DiscoveryPreferences>): Promise<DiscoveryPreferences> {
  const token = await getAccessToken();
  if (!token) throw new Error('Sign in to change discovery preferences.');
  const res = await fetch(`${getApiBaseUrl()}/profile/preferences`, {
    method: updates ? 'PUT' : 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(updates && { 'Content-Type': 'application/json' }) },
    ...(updates && { body: JSON.stringify(updates) }),
  });
  const result = await res.json();
  if (!res.ok || !result.success) throw new Error(result.message || 'Could not load discovery preferences.');
  return result.data;
}

export async function clearDiscoveryLocation(): Promise<void> {
  const token = await getAccessToken();
  if (!token) throw new Error('Sign in to change location settings.');
  const res = await fetch(`${getApiBaseUrl()}/profile/location`, {
    method: 'DELETE', headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Could not clear your location.');
}
