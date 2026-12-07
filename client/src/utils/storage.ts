import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { getLocationName, getLocationCoordinates } from './location';

const KEYS = {
  ACCESS_TOKEN: 'vibematch_access_token',
  REFRESH_TOKEN: 'vibematch_refresh_token',
  USER: 'vibematch_user_profile',
  ONBOARDING_COMPLETED: 'vibematch_onboarding_completed',
};

const isWeb = Platform.OS === 'web';

export const setSecureItem = async (key: string, value: string): Promise<void> => {
  if (isWeb) {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
  } else {
    await SecureStore.setItemAsync(key, value);
  }
};

export const getSecureItem = async (key: string): Promise<string | null> => {
  if (isWeb) {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
    return null;
  }
  return await SecureStore.getItemAsync(key);
};

export const removeSecureItem = async (key: string): Promise<void> => {
  if (isWeb) {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
    }
  } else {
    await SecureStore.deleteItemAsync(key);
  }
};

export const saveAuthTokens = async (accessToken: string, refreshToken: string): Promise<void> => {
  await setSecureItem(KEYS.ACCESS_TOKEN, accessToken);
  await setSecureItem(KEYS.REFRESH_TOKEN, refreshToken);
};

export const getAccessToken = async (): Promise<string | null> => {
  return await getSecureItem(KEYS.ACCESS_TOKEN);
};

export const getRefreshToken = async (): Promise<string | null> => {
  return await getSecureItem(KEYS.REFRESH_TOKEN);
};

export const saveUserCache = async (user: any): Promise<void> => {
  // The backend returns location as { name, latitude, longitude } but screens
  // render `location` as text. Cache a display-safe name string and keep the
  // coordinates in locationCoordinates for geolocation features.
  if (user && typeof user === 'object' && 'location' in user) {
    const coordinates = getLocationCoordinates(user.location) ?? user.locationCoordinates ?? null;
    const normalized = {
      ...user,
      location: getLocationName(user.location),
      locationCoordinates: coordinates,
    };
    await setSecureItem(KEYS.USER, JSON.stringify(normalized));
    return;
  }
  await setSecureItem(KEYS.USER, JSON.stringify(user));
};

export const getUserCache = async (): Promise<any | null> => {
  const json = await getSecureItem(KEYS.USER);
  return json ? JSON.parse(json) : null;
};

export const setOnboardingCompleted = async (completed: boolean): Promise<void> => {
  await setSecureItem(KEYS.ONBOARDING_COMPLETED, completed ? 'true' : 'false');
};

export const isOnboardingCompleted = async (): Promise<boolean> => {
  const val = await getSecureItem(KEYS.ONBOARDING_COMPLETED);
  return val === 'true';
};

export const clearAuthStorage = async (): Promise<void> => {
  await removeSecureItem(KEYS.ACCESS_TOKEN);
  await removeSecureItem(KEYS.REFRESH_TOKEN);
  await removeSecureItem(KEYS.USER);
  await removeSecureItem(KEYS.ONBOARDING_COMPLETED);
};

export const clearAuthData = clearAuthStorage;

