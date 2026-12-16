import { Router, Response } from 'express';
import { db } from '../db/store.js';
import { getOnboardingProgress, markOnboardingComplete } from '../services/onboarding.service.js';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth.js';

import profilePhotoRoutes from './profilePhotos.routes.js';
import { normalizeIntent } from '../services/intents.js';
import { getAge } from '../services/eligibility.js';
import { DEFAULT_RADIUS, DISCOVERY_RADII, parseCoordinates } from '../services/geo.js';

const router = Router();
router.use('/photos', profilePhotoRoutes);
const preferences = (user: { profileVisible?: boolean; discoveryRadiusKm?: number }) => ({
  profileVisible: user.profileVisible !== false,
  discoveryRadiusKm: user.discoveryRadiusKm ?? DEFAULT_RADIUS,
});

router.get('/preferences', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false });
  return res.json({ success: true, data: preferences(req.user) });
});

router.put('/preferences', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false });
  const { profileVisible, discoveryRadiusKm } = req.body ?? {};
  if ((profileVisible === undefined && discoveryRadiusKm === undefined) ||
      (profileVisible !== undefined && typeof profileVisible !== 'boolean') ||
      (discoveryRadiusKm !== undefined && !DISCOVERY_RADII.some((value) => value === discoveryRadiusKm))) {
    return res.status(400).json({ success: false, message: 'Provide a valid profile visibility or discovery distance.' });
  }
  const user = db.setDiscoveryPreferences(req.user.id, profileVisible, discoveryRadiusKm);
  if (!user) return res.status(404).json({ success: false, message: 'Profile was not found.' });
  return res.json({ success: true, data: preferences(user) });
});

router.get('/', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false });

  const fresh = db.findUserById(req.user.id);
  if (!fresh) return res.status(404).json({ success: false, message: 'User not found' });

  const { passwordHash, ...safe } = fresh;
  return res.json({
    success: true,
    data: safe,
  });
});

router.put('/', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false });

  const { name, dateOfBirth, gender, bio, occupation, education, relationshipGoal } = req.body ?? {};
  if (name !== undefined && (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 60)) {
    return res.status(400).json({ success: false, message: 'Enter a name between 2 and 60 characters.' });
  }
  if (gender !== undefined && !['Man', 'Woman', 'Non-binary', 'Prefer not to say'].includes(gender)) {
    return res.status(400).json({ success: false, message: 'Choose a valid gender option.' });
  }
  if (dateOfBirth !== undefined) {
    const age = getAge(dateOfBirth);
    if (age === null) return res.status(400).json({ success: false, message: 'Enter a valid date of birth.' });
    if (age < 18) return res.status(403).json({ success: false, message: 'You must be at least 18 to join VibeMatch.' });
  }
  const updated = db.updateUser(req.user.id, {
    ...(name && { name: name.trim() }),
    ...(dateOfBirth && { dateOfBirth }),
    ...(gender && { gender }),
    ...(bio !== undefined && { bio }),
    ...(occupation !== undefined && { occupation }),
    ...(education !== undefined && { education }),
    ...(relationshipGoal !== undefined && { relationshipGoal }),
  });

  if (!updated) return res.status(404).json({ success: false, message: 'User not found' });

  const { passwordHash, ...safe } = updated;
  return res.json({ success: true, data: safe });
});

router.put('/location', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false });
  const { locationName, latitude, longitude, source = 'manual' } = req.body ?? {};
  const coordinates = parseCoordinates(latitude, longitude);
  if (!coordinates || typeof locationName !== 'string' || !locationName.trim() || locationName.trim().length > 100 ||
      (source !== 'gps' && source !== 'manual')) {
    return res.status(400).json({ success: false, message: 'Provide a valid location and coordinates.' });
  }
  db.setUserLocation(req.user.id, locationName.trim(), coordinates.latitude, coordinates.longitude, source);
  const updated = db.findUserById(req.user.id);
  return res.json({ success: true, data: updated?.location });
});

router.delete('/location', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false });
  db.clearUserLocation(req.user.id);
  return res.json({ success: true });
});

router.put('/interests', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false });
  const { interests } = req.body ?? {};
  if (!Array.isArray(interests) || interests.length < 3 || interests.length > 25 ||
      interests.some((value: unknown) => typeof value !== 'string' || !value.trim() || value.trim().length > 64)) {
    return res.status(400).json({ success: false, message: 'Choose 3 to 25 valid interests.' });
  }
  const normalized: string[] = interests.map((value: string) => value.trim());
  if (new Set(normalized.map(value => value.toLowerCase())).size !== normalized.length) {
    return res.status(400).json({ success: false, message: 'Choose distinct interests.' });
  }
  db.setUserInterests(req.user.id, normalized);
  const updated = db.findUserById(req.user.id);
  return res.json({ success: true, data: updated?.interests || [] });
});

router.put('/intent', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false });
  const { intents } = req.body ?? {};
  if (!Array.isArray(intents) || !intents.length || intents.length > 7) {
    return res.status(400).json({ success: false, message: 'Choose one or more supported connection intents.' });
  }
  const normalized = intents.map(normalizeIntent);
  if (normalized.some((intent) => !intent)) {
    return res.status(400).json({ success: false, message: 'An unsupported connection intent was selected.' });
  }
  db.setUserIntents(req.user.id, [...new Set(normalized.filter((intent): intent is string => Boolean(intent)))]);
  const updated = db.findUserById(req.user.id);
  return res.json({ success: true, data: updated?.intents || [] });
});

router.post('/verify', authMiddleware, (_req: AuthenticatedRequest, res: Response) => {
  // A request from a signed-in client is not an identity/liveness result.
  // No biometric uploads are accepted while a trusted provider is unavailable.
  return res.status(503).json({
    success: false,
    code: 'VERIFICATION_UNAVAILABLE',
    status: 'UNVERIFIED',
    verified: false,
    message: 'Face verification is unavailable. You can continue without a verified badge.',
  });
});

router.get('/verification-status', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false });
  const fresh = db.findUserById(req.user.id);
  if (!fresh) return res.status(404).json({ success: false });
  const status = fresh.verificationStatus || 'unverified';
  return res.json({
    success: true,
    available: false,
    status: status.toUpperCase(),
    verified: status === 'verified',
    message: 'New face verification is currently unavailable.',
  });
});

router.get('/completion', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Authentication required' });
  return res.json({ success: true, ...getOnboardingProgress(req.user) });
});

router.post('/onboarding/complete', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Authentication required' });
  const progress = markOnboardingComplete(req.user.id);
  if (!progress) return res.status(404).json({ success: false, message: 'User not found' });
  if (!progress.completed) {
    return res.status(409).json({ success: false, message: 'Save the remaining onboarding steps first.', ...progress });
  }
  return res.json({ success: true, ...progress });
});


router.delete('/account', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Authentication required' });
  const confirmation = typeof req.body?.confirm === 'string' ? req.body.confirm.trim().toUpperCase() : '';
  if (confirmation !== 'DELETE') {
    return res.status(400).json({
      success: false,
      code: 'CONFIRMATION_REQUIRED',
      message: 'Type DELETE to confirm that you want to delete your account.',
    });
  }
  const deleted = db.deleteAccount(req.user.id);
  if (!deleted) return res.status(404).json({ success: false, message: 'Account not found' });
  console.info('[Account] Account and its data deleted on user request');
  return res.json({ success: true, deleted: true });
});

export default router;
