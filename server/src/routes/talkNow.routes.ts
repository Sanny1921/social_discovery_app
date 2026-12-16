import { Router, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db/store.js';
import { sqlite } from '../db/sqlite.js';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth.js';
import { notifyTalkMatch } from '../socket/index.js';
import { notifyPush } from '../services/push.service.js';
import { getAge, isAdult } from '../services/eligibility.js';
import { freshCoordinates, privateDistanceLabel } from '../services/geo.js';

const router = Router();

router.post('/join', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false });

  const userId = req.user.id;
  const { topic = 'General' } = req.body ?? {};
  if (typeof topic !== 'string' || topic.trim().length > 60) {
    return res.status(400).json({ success: false, message: 'Select a valid Talk Now topic.' });
  }
  const sanitizedTopic = topic.trim() === 'General Interests' ? 'General' : topic.trim() || 'General';
  if (!isAdult(req.user.dateOfBirth) || !req.user.profileVisible) {
    return res.status(403).json({ success: false, message: 'Finish your eligible profile and make it visible to find new matches.' });
  }
  const coordinates = freshCoordinates(req.user.location);
  if (!coordinates) {
    return res.status(422).json({ success: false, code: 'LOCATION_REQUIRED', message: 'Set or refresh your location to find nearby matches.' });
  }

  const matchResult = db.findTalkNowMatch(userId, sanitizedTopic);

  if (matchResult) {
    const candidate = matchResult.candidate;
    const match = db.createMatch(userId, candidate.id, sanitizedTopic);
    const userProfile = db.findUserById(userId);
    const candidateProfile = candidate;
    const distance = privateDistanceLabel(matchResult.distance);
    db.cancelTalkNowSession(userId);

    if (matchResult.candidateSessionId) {
      sqlite
        .prepare("UPDATE talk_now_sessions SET status = 'matched', matched_at = ? WHERE id = ?")
        .run(new Date().toISOString(), matchResult.candidateSessionId);
    }

    notifyTalkMatch(candidate.id, {
      matchId: match.id,
      userId: req.user.id,
      name: userProfile?.name || 'Vibe Partner',
      avatar: userProfile?.photos?.[0] || userProfile?.avatar || '',
      topic: sanitizedTopic,
      distance,
      verified: Boolean(userProfile?.isVerified),
    });

    notifyPush(candidate.id, 'talkNow', {
      title: 'Talk Now match',
      body: `${userProfile?.name || 'Someone nearby'} is free to talk about ${sanitizedTopic}`,
      data: { type: 'talk-now', matchId: match.id },
    });

    return res.json({
      success: true,
      matched: true,
      match: {
        matchId: match.id,
        userId: candidate.id,
        name: candidateProfile?.name || 'Vibe Partner',
        avatar: candidateProfile?.photos?.[0] || candidateProfile?.avatar || '',
        topic: sanitizedTopic,
        age: getAge(candidateProfile.dateOfBirth),
        distance,
        verified: Boolean(candidateProfile.isVerified),
      },
    });
  }

  const session = db.createTalkNowSession({
    id: uuidv4(),
    userId,
    topic: sanitizedTopic,
    status: 'searching',
    latitude: coordinates.latitude,
    longitude: coordinates.longitude,
    startedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
  });

  return res.json({
    success: true,
    matched: false,
    data: { id: session.id, expiresAt: session.expiresAt },
    message: 'Searching for nearby vibe matches...',
  });
});

router.delete('/leave', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false });
  const cancelled = db.cancelTalkNowSession(req.user.id);
  return res.json({ success: true, cancelled });
});

router.get('/status', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false });
  const active = db.getActiveSession(req.user.id);
  return res.json({
    success: true,
    data: active ? { searching: true, session: { id: active.id, topic: active.topic, expiresAt: active.expiresAt } } : { searching: false },
  });
});

export default router;
