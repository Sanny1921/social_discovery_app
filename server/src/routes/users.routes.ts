import { Router, Response } from 'express';
import { db } from '../db/store.js';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth.js';
import { normalizeIntent } from '../services/intents.js';
import { getAge, isAdult } from '../services/eligibility.js';
import { DEFAULT_RADIUS, distanceKm, freshCoordinates, privateDistanceLabel } from '../services/geo.js';

const router = Router();

router.get('/discovery', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  const viewer = req.user;
  if (!viewer) return res.status(401).json({ success: false });
  if (!isAdult(viewer.dateOfBirth)) return res.status(403).json({ success: false, message: 'Complete your eligible profile first.' });
  const origin = freshCoordinates(viewer.location);
  if (!origin) return res.json({ success: true, data: [], locationRequired: true });

  const intent = normalizeIntent(req.query.intent);
  const mood = typeof req.query.mood === 'string' ? req.query.mood.trim().toLowerCase() : '';
  if ((req.query.intent !== undefined && !intent) ||
      (req.query.mood !== undefined && (!mood || mood.length > 60))) {
    return res.status(400).json({ success: false, message: 'Choose a valid intent or Talk Now mood.' });
  }
  const requestedLimit = Number(req.query.limit ?? 30);
  const limit = Number.isInteger(requestedLimit) && requestedLimit > 0 ? Math.min(requestedLimit, 100) : 30;
  const radius = viewer.discoveryRadiusKm ?? DEFAULT_RADIUS;
  // One bounded page of candidates, hydrated in bulk, with Talk Now topics read
  // in a single query: the work per request no longer grows with the user table.
  const candidates = db.getActiveUsersForDiscovery(viewer.id);
  const activeTopics = db.getActiveTalkNowTopics(candidates.map((user) => user.id));
  const nearby = candidates.flatMap((user) => {
    const coordinates = freshCoordinates(user.location);
    if (!coordinates) return [];
    const distance = distanceKm(origin, coordinates);
    if (distance > Math.min(radius, user.discoveryRadiusKm ?? DEFAULT_RADIUS)) return [];
    return [{user, distance, activeMood: activeTopics.get(user.id) ?? null}];
  }).sort((a, b) => a.distance - b.distance);
  const availableMoods = [...new Set(nearby.flatMap(({ activeMood }) => activeMood ? [activeMood] : []))].sort();
  const filtered = nearby.filter(({ user, activeMood }) =>
    (!intent || user.intents.includes(intent)) && (!mood || activeMood?.toLowerCase() === mood)).slice(0, limit);

  return res.json({
    success: true,
    locationRequired: false,
    availableMoods,
    data: filtered.map(({user: u, distance, activeMood}) => ({
      id: u.id,
      name: u.name,
      age: getAge(u.dateOfBirth),
      avatar: u.photos[0] || u.avatar || '',
      detailImage: u.photos[1] || u.photos[0] || u.avatar || '',
      distance: privateDistanceLabel(distance),
      location: u.location?.name || '',
      online: false,
      vibes: u.interests,
      intent: u.intents[0] ?? '',
      connectionIntents: u.intents,
      mood: activeMood,
      bio: u.bio || '',
      likes: 0,
      commentsCount: 0,
      hasLiked: false,
      verificationStatus: u.isVerified ? 'verified' : 'not_started',
      verified: u.isVerified,
      isAvailable: Boolean(activeMood),
      messages: [],
    })),
  });
});
export default router;
