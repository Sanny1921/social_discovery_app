import { API_BASE_URL } from '../config/api';
import { DEMO_MODE } from '../config/demo';
import { DEMO_USERS } from '../data/demoData';
import { getAccessToken } from '../utils/storage';
import { getLocationName, formatLocationName, getLocationCoordinates, LocationValue } from '../utils/location';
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

export const fetchDiscoveryFeed = async (limit = 20): Promise<User[]> => {
  if (DEMO_MODE) {
    return DEMO_USERS.slice(0, limit);
  }
  try {
    const token = await getAccessToken();
    if (token) {
      const res = await fetch(`${API_BASE_URL}/users/discovery?limit=${limit}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.data) && data.data.length > 0) {
        return data.data.map((u: ApiUser) => normalizeApiUser(u));
      }
    }
  } catch (err) {
    console.warn('[MatchingService] Error fetching discovery feed from backend:', err);
  }
  return [];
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
  try {
    const token = await getAccessToken();
    if (token) {
      const res = await fetch(`${API_BASE_URL}/talk-now/join`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ topic: topic || 'General' }),
      });
      const data = await res.json();
      if (data.success && data.matched && data.match) {
        const feed = await fetchDiscoveryFeed();
        const candidate = feed.find((u) => u.id === data.match.userId);
        if (candidate) return candidate;

        return {
          id: data.match.userId,
          name: data.match.name || 'VibeMatch Partner',
          age: data.match.age || 23,
          avatar: data.match.avatar || '',
          distance: '0.8 km away',
          location: formatLocationName(data.match.location),
          online: true,
          vibes: [topic],
          bio: `Matched on ${topic}!`,
          likes: 0,
          commentsCount: 0,
          hasLiked: false,
          verificationStatus: 'unverified',
          verified: false,
          messages: [],
        };
      }
    }
  } catch (err) {
    console.warn('[MatchingService] findVibeMatch backend error:', err);
  }
  return null;
};
