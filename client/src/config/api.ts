import Constants from 'expo-constants';
import { DEMO_MODE } from './demo';
import { Platform } from 'react-native';

const isLocalhostUrl = (url: string): boolean => {
  return /\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(url);
};

export const getApiBaseUrl = (): string => {
  if (DEMO_MODE) return '';
  const envUrl = (process.env.EXPO_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');

  // 1. Web browser
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.location && window.location.hostname) {
      const host = window.location.hostname;
      if (host === 'localhost' || host === '127.0.0.1') {
        return 'http://localhost:5000/api';
      }
      return `http://${host}:5000/api`;
    }
    return envUrl || 'http://localhost:5000/api';
  }

  // 2. Standalone / Production APK or AAB (!__DEV__): must use public EXPO_PUBLIC_API_URL
  const isDev = typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production';
  if (!isDev) {
    if (envUrl && !isLocalhostUrl(envUrl)) {
      return envUrl;
    }
    console.warn(
      '[API] EXPO_PUBLIC_API_URL is missing or points to localhost in a production build. Set a public HTTPS backend URL in GitHub Secrets / EAS env.'
    );
    return envUrl && !isLocalhostUrl(envUrl) ? envUrl : '';
  }

  // 3. Expo Go / Local Development: auto-detect development machine IP from Metro hostUri
  const candidateHostUris = [
    Constants.expoConfig?.hostUri,
    (Constants as any).manifest2?.extra?.expoGo?.debuggerHost,
    (Constants as any).manifest?.debuggerHost,
    (Constants as any).linkingUri,
    (Constants as any).experienceUrl,
  ];

  for (const rawUri of candidateHostUris) {
    if (rawUri && typeof rawUri === 'string' && !rawUri.includes('exp.direct') && !rawUri.includes('ngrok')) {
      const cleaned = rawUri.replace(/^[a-z]+:\/\//i, '').split('/')[0];
      const ip = cleaned.split(':')[0];
      if (ip && /^\d+\.\d+\.\d+\.\d+$/.test(ip) && ip !== '127.0.0.1') {
        return `http://${ip}:5000/api`;
      }
    }
  }

  if (envUrl && !isLocalhostUrl(envUrl)) {
    return envUrl;
  }

  return 'http://localhost:5000/api';
};

export const getSocketBaseUrl = (): string => {
  const apiBase = getApiBaseUrl();
  return apiBase.replace(/\/api\/?$/, '');
};

// Dynamic proxy object so template literals `${API_BASE_URL}/...` evaluate dynamically
export const API_BASE_URL: string = {
  toString: () => getApiBaseUrl(),
  valueOf: () => getApiBaseUrl(),
  [Symbol.toPrimitive]: () => getApiBaseUrl(),
} as unknown as string;
