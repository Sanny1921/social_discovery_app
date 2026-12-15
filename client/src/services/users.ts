import { API_BASE_URL } from '../config/api';
import { DEMO_MODE } from '../config/demo';
import { DEMO_PROFILE } from '../data/demoData';
import { getAccessToken, getUserCache, saveUserCache } from '../utils/storage';
import { getLocationName, getLocationCoordinates } from '../utils/location';
import { User, updateActiveUser } from '../data/mockData';

export const fetchUserProfile = async (_userId?: string): Promise<User | null> => {
  if (DEMO_MODE) {
    await saveUserCache(DEMO_PROFILE);
    updateActiveUser(DEMO_PROFILE as any);
    return DEMO_PROFILE;
  }
  try {
    const token = await getAccessToken();
    if (token) {
      const res = await fetch(`${API_BASE_URL}/profile`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success && data.data) {
        const u = data.data;
        const photos = Array.isArray(u.photos)
          ? u.photos.map((p: any) => (typeof p === 'string' ? p : p.photo_url || p.url))
          : [];
        const primaryAvatar = photos[0] || u.avatar || '';

        const userObj: User = {
          id: u.id,
          name: u.name || '',
          age: u.dateOfBirth
            ? Math.floor((Date.now() - new Date(u.dateOfBirth).getTime()) / 31557600000)
            : 0,
          avatar: primaryAvatar,
          detailImage: photos[1] || primaryAvatar,
          distance: '0 km away',
          location: getLocationName(u.location),
          locationCoordinates: getLocationCoordinates(u.location),
          online: true,
          vibes: u.interests && u.interests.length > 0 ? u.interests : [],
          bio: u.bio || '',
          likes: 0,
          commentsCount: 0,
          hasLiked: false,
          messages: [],
          verificationStatus: u.verificationStatus === 'verified' && u.isVerified === true
            ? 'verified' : u.verificationStatus === 'pending' || u.verificationStatus === 'failed'
              ? u.verificationStatus : 'unverified',
          intent: (u.intents && u.intents[0]) || '',
          connectionIntents: u.intents && u.intents.length > 0 ? u.intents : [],
          isAvailable: true,
          phoneVerified: Boolean(u.phone),
          profileVerified: u.verificationStatus === 'verified' && u.isVerified === true,
          profilePhotos: photos,
          talkNowAvailable: photos.length >= 2,
        };

        await saveUserCache(userObj);
        updateActiveUser(userObj as any);
        return userObj;
      }
    }
  } catch (err) {
    console.warn('[UsersService] Error fetching profile:', err);
  }

  const cached = await getUserCache();
  return cached ? { ...cached, isVerified: false, profileVerified: false, verified: false, verificationStatus: 'unverified' } : null;
};

class ProfileRequestError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'ProfileRequestError';
  }
}

async function requestOwnProfile<T>(suffix: string, method: 'GET' | 'PUT' | 'POST', body?: unknown): Promise<T> {
  const token = await getAccessToken();
  if (!token) throw new ProfileRequestError('Please sign in again to continue.', 401);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`${API_BASE_URL}/profile${suffix}`, {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || payload?.success !== true) {
      throw new ProfileRequestError(
        response.status < 500 && typeof payload?.message === 'string'
          ? payload.message
          : 'Could not save your changes. Please try again.',
        response.status,
      );
    }
    return payload as T;
  } catch (error) {
    if (error instanceof ProfileRequestError) throw error;
    throw new ProfileRequestError('Could not reach VibeMatch. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
  }
}

async function updateSavedProfileCache(patch: object): Promise<void> {
  try {
    const merged = { ...(await getUserCache()), ...patch };
    await saveUserCache(merged);
    updateActiveUser(merged);
  } catch {
    // The server has already committed the change; a local cache failure
    // should not report the server mutation as failed.
    console.warn('[UsersService] Saved profile could not be cached locally.');
  }
}

export const updateBasicProfile = async (profileData: {
  name?: string;
  dateOfBirth?: string;
  gender?: string;
  bio?: string;
  occupation?: string;
  education?: string;
  relationshipGoal?: string;
}): Promise<boolean> => {
  const { data } = await requestOwnProfile<{ data: object }>('', 'PUT', profileData);
  await updateSavedProfileCache(data);
  return true;
};

export const saveUserPhotos = async (photoUrls: string[]): Promise<boolean> => {
  try {
    const token = await getAccessToken();
    if (token) {
      const res = await fetch(`${API_BASE_URL}/profile/photos`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ photos: photoUrls }),
      });
      const data = await res.json();
      if (data.success) {
        const cached = (await getUserCache()) || {};
        const primaryAvatar = photoUrls[0] || cached.avatar;
        const merged = {
          ...cached,
          avatar: primaryAvatar,
          profilePhotos: photoUrls,
          talkNowAvailable: photoUrls.length >= 2,
        };
        await saveUserCache(merged);
        updateActiveUser(merged);
        return true;
      }
    }
  } catch (err) {
    console.warn('[UsersService] saveUserPhotos network error:', err);
  }

  return true;
};

export const saveUserInterests = async (interests: string[]): Promise<boolean> => {
  const { data } = await requestOwnProfile<{ data: string[] }>('/interests', 'PUT', { interests });
  await updateSavedProfileCache({ vibes: data, interests: data });
  return true;
};

export const saveUserIntents = async (intents: string[]): Promise<boolean> => {
  const { data } = await requestOwnProfile<{ data: string[] }>('/intent', 'PUT', { intents });
  await updateSavedProfileCache({ connectionIntents: data, intents: data, intent: data[0] || '' });
  return true;
};

export const saveUserLocation = async (
  locationName: string,
  latitude: number,
  longitude: number,
  source: 'gps' | 'manual',
): Promise<boolean> => {
  const { data } = await requestOwnProfile<{ data: unknown }>('/location', 'PUT', {
    locationName, latitude, longitude, source,
  });
  await updateSavedProfileCache({ location: data });
  return true;
};

export const fetchProfileCompletion = async () => {
  try {
    const token = await getAccessToken();
    if (token) {
      const res = await fetch(`${API_BASE_URL}/profile/completion`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return await res.json();
    }
  } catch (err) {
    console.warn('[UsersService] fetchProfileCompletion error:', err);
  }
  return { completed: true, photoCount: 2 };
};

export const fetchAvailableInterests = async (): Promise<{ id: string; name: string }[]> => {
  try {
    const res = await fetch(`${API_BASE_URL}/interests`);
    const data = await res.json();
    if (data.success && Array.isArray(data.data)) {
      return data.data;
    }
  } catch (e) {
    console.warn('[UsersService] fetchAvailableInterests network error:', e);
  }

  return [
    { id: 'gaming', name: 'Gaming' },
    { id: 'dancing', name: 'Dancing' },
    { id: 'music', name: 'Music' },
    { id: 'movies', name: 'Movies' },
    { id: 'photography', name: 'Photography' },
    { id: 'books', name: 'Books' },
    { id: 'traveling', name: 'Traveling' },
    { id: 'gym_fitness', name: 'Gym & Fitness' },
  ];
};

export const fetchAvailableIntents = async (): Promise<{ id: string; name: string }[]> => {
  try {
    const res = await fetch(`${API_BASE_URL}/intents`);
    const data = await res.json();
    if (data.success && Array.isArray(data.data)) {
      return data.data;
    }
  } catch (e) {
    console.warn('[UsersService] fetchAvailableIntents network error:', e);
  }

  return [
    { id: 'dating', name: 'Dating' },
    { id: 'friendship', name: 'Friendship' },
    { id: 'networking', name: 'Networking' },
    { id: 'just_talking', name: 'Just Talking' },
  ];
};
