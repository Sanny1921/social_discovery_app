import { API_BASE_URL } from '../config/api';
import { DEMO_MODE } from '../config/demo';
import { DEMO_USERS } from '../data/demoData';
import { getAccessToken } from '../utils/storage';
import { getLocationName, getLocationCoordinates, LocationValue } from '../utils/location';
import { User } from '../data/mockData';

/** Shape of a user as the API returns it: location is an object, not a string. */
interface ApiUser extends Omit<Partial<User>, 'location'> {
  location?: LocationValue;
}

/** Converts an API user into a UI-safe User: location becomes its display
    name, coordinates are preserved in locationCoordinates. */
const normalizeApiUser = (u: ApiUser): User => {
  const coordinates = getLocationCoordinates(u?.location);
  return {
    ...u,
    location: getLocationName(u?.location),
    locationCoordinates: coordinates ?? u?.locationCoordinates ?? null,
  } as User;
};

export interface MatchingCriteria {
  topic: string;
  maxDistanceKm: number;
}

export interface SwipeResponse {
  match: boolean;
  matchData?: {
    matchId: string;
    matchedUser: User;
  };
}

export const fetchIntentOptions = async (): Promise<{ id: string; name: string }[]> => {
  const res = await fetch(API_BASE_URL + '/intents');
  const result = await res.json();
  if (!res.ok || !result.success || !Array.isArray(result.data)) throw new Error('Unable to load connection intents.');
  return result.data;
};

export const fetchDiscoverySnapshot = async (limit = 20, intent?: string, mood?: string): Promise<{ users: User[]; locationRequired: boolean; moods: string[] }> => {
  if (DEMO_MODE) return { users: DEMO_USERS.slice(0, limit), locationRequired: false, moods: [] };
  const token = await getAccessToken();
  if (!token) throw new Error('Sign in to see nearby profiles.');
  const query = new URLSearchParams({ limit: String(limit) });
  if (intent) query.set('intent', intent);
  if (mood) query.set('mood', mood);
  const res = await fetch(API_BASE_URL + '/users/discovery?' + query, {
    headers: { Authorization: 'Bearer ' + token },
  });
  const data = await res.json();
  if (!res.ok || !data.success || !Array.isArray(data.data)) {
    throw new Error(data.message || 'Could not load nearby profiles.');
  }
  return { users: data.data.map((user: ApiUser) => normalizeApiUser(user)), locationRequired: Boolean(data.locationRequired), moods: Array.isArray(data.availableMoods) ? data.availableMoods : [] };
};

export const fetchDiscoveryFeed = async (limit = 20): Promise<User[]> => {
  try { return (await fetchDiscoverySnapshot(limit)).users; }
  catch { return []; }
};

export const sendSwipe = async (toUserId: string, action: 'LIKE' | 'PASS' | 'SUPERLIKE'): Promise<SwipeResponse> => {
  return {
    match: action === 'LIKE' || action === 'SUPERLIKE',
    matchData: {
      matchId: `match-${toUserId}`,
      matchedUser: { id: toUserId } as any,
    },
  };
};

export const fetchUserMatches = async (): Promise<any[]> => {
  try {
    const token = await getAccessToken();
    if (token) {
      const res = await fetch(`${API_BASE_URL}/matches`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        return data.data;
      }
    }
  } catch (e) {
    console.warn('[MatchingService] fetchUserMatches error:', e);
  }
  return [];
};

export const fetchReceivedLikes = async (): Promise<any[]> => {
  return [];
};

export const joinMatchingPool = async (_userId: string, _criteria: MatchingCriteria): Promise<boolean> => {
  return true;
};

export const leaveMatchingPool = async (_userId: string): Promise<boolean> => {
  return true;
};

export const findVibeMatch = async (_userId: string, topic: string): Promise<User | null> => {
  if (DEMO_MODE) {
    const partner = DEMO_USERS.find((u) => u.vibes.some((v) => v.toLowerCase() === (topic || '').toLowerCase())) || DEMO_USERS[0];
    return { ...partner, vibes: [topic || 'General', ...partner.vibes] };
  }
  return null;
};
