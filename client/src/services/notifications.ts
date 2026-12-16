import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { API_BASE_URL } from '../config/api';
import { getAccessToken } from '../utils/storage';

export interface NotificationPrefs {
  newMatches: boolean;
  newMessages: boolean;
  talkNow: boolean;
}

async function authorizedFetch(path: string, init: RequestInit = {}) {
  const token = await getAccessToken();
  if (!token) throw new Error('Sign in again to change notifications.');
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  let body: any = null;
  try { body = await response.json(); } catch { /* non-JSON */ }
  if (!response.ok || !body?.success) {
    throw new Error(body?.message || 'Notification settings could not be saved.');
  }
  return body.data as NotificationPrefs;
}

export const fetchNotificationPrefs = () => authorizedFetch('/notifications/prefs');

export const saveNotificationPrefs = (patch: Partial<NotificationPrefs>) =>
  authorizedFetch('/notifications/prefs', { method: 'PUT', body: JSON.stringify(patch) });

export type PushRegistrationResult = 'registered' | 'denied' | 'unsupported' | 'error';

/**
 * Asks for notification permission, gets the Expo push token for this device
 * and stores it on the server. Runs on Android and iOS only; the web build has
 * no push, so the Settings switches still save but no device token is created.
 */
export async function registerPushToken(): Promise<PushRegistrationResult> {
  if (Platform.OS === 'web') return 'unsupported';
  try {
    // Never ask for permission before the person has an account.
    const session = await getAccessToken();
    if (!session) return 'error';
    const Notifications: any = require('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldShowAlert: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });

    const existing = await Notifications.getPermissionsAsync();
    let status = existing?.status;
    if (status !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      status = requested?.status;
    }
    if (status !== 'granted') return 'denied';

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'VibeMatch',
        importance: Notifications.AndroidImportance?.DEFAULT ?? 3,
        vibrationPattern: [0, 200, 120, 200],
        lightColor: '#E8407F',
      });
    }

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return 'error';
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    if (!token) return 'error';

    const response = await fetch(`${API_BASE_URL}/notifications/token`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, platform: Platform.OS }),
    });
    return response.ok ? 'registered' : 'error';
  } catch (error) {
    console.warn('[Notifications] Push registration failed:', (error as Error)?.message ?? error);
    return 'error';
  }
}
