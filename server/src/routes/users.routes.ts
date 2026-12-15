import { Router, Response } from 'express';
import { db } from '../db/store.js';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth.js';
import { getAge, isAdult } from '../services/eligibility.js';
import { DEFAULT_RADIUS, distanceKm, freshCoordinates, privateDistanceLabel } from '../services/geo.js';

const router = Router();

router.get('/discovery', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  const viewer = req.user;
  if (!viewer) return res.status(401).json({ success: false });
  if (!isAdult(viewer.dateOfBirth)) return res.status(403).json({ success: false, message: 'Complete your eligible profile first.' });
  const origin = freshCoordinates(viewer.location);
  if (!origin) return res.json({ success: true, data: [], locationRequired: true });

  const requestedLimit = Number(req.query.limit ?? 30);
  const limit = Number.isInteger(requestedLimit) && requestedLimit > 0 ? Math.min(requestedLimit, 100) : 30;
  const radius = viewer.discoveryRadiusKm ?? DEFAULT_RADIUS;
  const nearby = db.getAllActiveUsers(viewer.id).flatMap((user) => {
    const coordinates = freshCoordinates(user.location);
    if (!coordinates) return [];
    const distance = distanceKm(origin, coordinates);
    return distance <= Math.min(radius, user.discoveryRadiusKm ?? DEFAULT_RADIUS) ? [{user, distance}] : [];
  }).sort((a, b) => a.distance - b.distance).slice(0, limit);

  return res.json({
    success: true,
    locationRequired: false,
    data: nearby.map(({user: u, distance}) => ({
      id: u.id,
      name: u.name,
      age: getAge(u.dateOfBirth),
      avatar: u.photos[0] || u.avatar || '',
      detailImage: u.photos[1] || u.photos[0] || u.avatar || '',
      distance: privateDistanceLabel(distance),
      location: u.location?.name || '',
      online: false,
      vibes: u.interests,
      bio: u.bio || '',
      likes: 0,
      commentsCount: 0,
      hasLiked: false,
      verificationStatus: u.isVerified ? 'verified' : 'not_started',
      verified: u.isVerified,
      isAvailable: Boolean(db.getActiveSession(u.id)),
      messages: [],
    })),
  });
});
export default router;
