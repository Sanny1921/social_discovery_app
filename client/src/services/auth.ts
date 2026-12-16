import { disconnectSocket } from './socket';
import { API_BASE_URL, getApiBaseUrl } from '../config/api';
import { DEMO_MODE, DEMO_TOKEN } from '../config/demo';
import { DEMO_AUTH_USER } from '../data/demoData';
import { saveAuthTokens, saveUserCache, getAccessToken, getUserCache, clearAuthStorage } from '../utils/storage';

const AUTH_REQUEST_TIMEOUT_MS = 15000;
const inFlightEmailSends = new Map<string, Promise<any>>();

export class AuthApiError extends Error {
  status?: number;
  retryAfterSeconds?: number;
  isNetworkError?: boolean;

  constructor(message: string, opts?: { status?: number; retryAfterSeconds?: number; isNetworkError?: boolean }) {
    super(message);
    this.name = 'AuthApiError';
    this.status = opts?.status;
    this.retryAfterSeconds = opts?.retryAfterSeconds;
    this.isNetworkError = opts?.isNetworkError;
  }
}

async function requestAuthJson<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<{ status: number; ok: boolean; data: T }> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new AuthApiError('Backend API URL is not configured. Check EXPO_PUBLIC_API_URL.', { isNetworkError: true });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), AUTH_REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });

    const contentType = res.headers.get('content-type') || '';
    const rawBody = await res.text();
    const isJsonContent = contentType.toLowerCase().includes('application/json');

    let parsed: any = null;
    if (rawBody) {
      if (isJsonContent || rawBody.trim().startsWith('{') || rawBody.trim().startsWith('[')) {
        try {
          parsed = JSON.parse(rawBody);
        } catch {
          throw new AuthApiError(
            res.ok
              ? 'Received malformed JSON response from server.'
              : `Server error (HTTP ${res.status}). Please try again.`,
            { status: res.status }
          );
        }
      } else {
        throw new AuthApiError(
          `Server returned an unexpected non-JSON response (HTTP ${res.status}). Make sure the backend API is running and reachable.`,
          { status: res.status }
        );
      }
    }

    if (!res.ok) {
      const retryHeader = res.headers.get('retry-after');
      const retryAfterSeconds =
        typeof parsed?.retryAfter === 'number'
          ? parsed.retryAfter
          : typeof parsed?.retryAfterSeconds === 'number'
            ? parsed.retryAfterSeconds
            : retryHeader && /^\d+$/.test(retryHeader.trim())
              ? parseInt(retryHeader.trim(), 10)
              : undefined;
      throw new AuthApiError(parsed?.message || `Request failed (HTTP ${res.status})`, {
        status: res.status,
        retryAfterSeconds,
      });
    }

    return { status: res.status, ok: res.ok, data: (parsed ?? {}) as T };
  } catch (error: any) {
    if (error instanceof AuthApiError) {
      throw error;
    }
    if (error?.name === 'AbortError') {
      throw new AuthApiError('Request timed out. Please check your connection to the backend server.', {
        isNetworkError: true,
      });
    }
    throw new AuthApiError(error?.message || 'Network error. Please check your internet connection.', {
      isNetworkError: true,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

export interface AuthUser {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  dateOfBirth?: string | null;
  gender?: string;
  bio?: string;
  avatar?: string;
  photos?: string[];
  interests?: string[];
  intents?: string[];
  isVerified?: boolean;
  phoneVerified?: boolean;
  twoFactorEnabled?: boolean;
  accountStatus?: string;
  location?: {
    name: string;
    latitude?: number;
    longitude?: number;
  } | null;
}

export const sendEmailOTP = async (email: string) => {
  const cleanEmail = email.trim().toLowerCase();
  const existingRequest = inFlightEmailSends.get(cleanEmail);
  if (existingRequest) {
    return existingRequest;
  }

  const requestPromise = (async () => {
    try {
      const { data } = await requestAuthJson('/auth/send-email-otp', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail }),
      });
      if (!data?.success) {
        throw new AuthApiError(data?.message || 'Failed to send verification email');
      }
      return data;
    } catch (error: any) {
      console.warn('[AuthService] sendEmailOTP error:', error?.message || 'Request failed');
      throw error;
    } finally {
      inFlightEmailSends.delete(cleanEmail);
    }
  })();

  inFlightEmailSends.set(cleanEmail, requestPromise);
  return requestPromise;
};

export const verifyEmailOTP = async (email: string, otp: string, acceptedTerms = false) => {
  const cleanEmail = email.trim().toLowerCase();
  try {
    const existingToken = await getAccessToken();
    const headers: Record<string, string> = {};
    if (existingToken) {
      headers.Authorization = `Bearer ${existingToken}`;
    }

    const { data } = await requestAuthJson('/auth/verify-email-otp', {
      method: 'POST',
      headers,
      body: JSON.stringify({ email: cleanEmail, otp: otp.trim(), acceptedTerms }),
    });
    if (data?.success && data?.token) {
      await saveAuthTokens(data.token, data.token);
      await saveUserCache(data.user);
      return data;
    }
    throw new Error(data?.message || 'Email verification failed');
  } catch (error: any) {
    console.warn('[AuthService] verifyEmailOTP error:', error?.message || 'Verification failed');
    throw error;
  }
};



export const fetchCurrentUser = async (): Promise<AuthUser | null> => {
  const token = await getAccessToken();
  if (!token || token === 'mock-otp-token') return null;

  try {
    const res = await fetch(`${API_BASE_URL}/auth/me`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    const data = await res.json();
    if (data.success && data.user) {
      await saveUserCache(data.user);
      return data.user;
    }
  } catch (error: any) {
    console.warn('[AuthService] Fetch /me error:', error?.message || error);
  }

  const cached = await getUserCache();
  return cached || null;
};

export const logoutUser = async () => {
  disconnectSocket();
  try {
    await clearAuthStorage();
  } catch (e) {
    console.warn('[AuthService] Logout storage clear failed:', e);
  }
};

export const ensureAuthenticated = async (): Promise<{ token: string; user: AuthUser } | null> => {
  if (DEMO_MODE) {
    await saveAuthTokens(DEMO_TOKEN, DEMO_TOKEN);
    await saveUserCache(DEMO_AUTH_USER);
    return { token: DEMO_TOKEN, user: DEMO_AUTH_USER as unknown as AuthUser };
  }
  const existingToken = await getAccessToken();
  const existingUser = await getUserCache();

  if (existingToken && existingToken !== 'mock-otp-token') {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/me`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${existingToken}`,
        },
      });
      const data = await res.json();
      if (data.success && data.user) {
        return { token: existingToken, user: data.user };
      }
    } catch {}
    if (existingUser) {
      return { token: existingToken, user: existingUser };
    }
  }

  return null;
};
