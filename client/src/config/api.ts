import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { DEMO_MODE } from './demo';
import { getConfiguredEndpoints, type Endpoints } from './endpoint';

function developmentHost(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return window.location.hostname || 'localhost';
  }
  const rawMetroHost = Constants.expoConfig?.hostUri;
  // A Metro tunnel is not also a tunnel for the API. In that case pass an
  // explicit URL instead of attempting to use the tunnel's host on port 5000.
  const metroHost = rawMetroHost?.replace(/^[a-z]+:\/\//i, '').split(/[/:]/)[0];
  if (metroHost && /^\d{1,3}(?:\.\d{1,3}){3}$/.test(metroHost) && !/^127\./.test(metroHost)) {
    return metroHost;
  }
  return Platform.OS === 'android' ? '10.0.2.2' : 'localhost';
}

function getEndpoints(): Endpoints {
  // Expo substitutes only this direct property expression when bundling.
  const configured = process.env.EXPO_PUBLIC_API_URL;
  const development = typeof __DEV__ !== 'undefined' && __DEV__;
  if (DEMO_MODE && development) return { apiBaseUrl: '', socketBaseUrl: '' };
  if (configured?.trim() || !development) return getConfiguredEndpoints(configured, !development);
  return getConfiguredEndpoints(`http://${developmentHost()}:5000/api`, false);
}

export const getApiBaseUrl = () => getEndpoints().apiBaseUrl;
export const getSocketBaseUrl = () => getEndpoints().socketBaseUrl;

// Keep existing interpolated API requests centralized and resolve on use.
export const API_BASE_URL: string = {
  toString: getApiBaseUrl,
  valueOf: getApiBaseUrl,
  [Symbol.toPrimitive]: getApiBaseUrl,
} as unknown as string;
