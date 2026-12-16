import { Router, Response } from 'express';
import { db } from '../db/store.js';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

export const REPORT_REASONS = [
  { id: 'harassment', label: 'Harassment or threats' },
  { id: 'spam', label: 'Spam or a fake profile' },
  { id: 'nudity', label: 'Nudity or sexual content' },
  { id: 'underage', label: 'Someone under 18' },
  { id: 'scam', label: 'Scam or asking for money' },
  { id: 'other', label: 'Something else' },
] as const;

const REASON_IDS = REPORT_REASONS.map((reason) => reason.id);

router.get('/reasons', (_req, res: Response) => {
  return res.json({ success: true, data: REPORT_REASONS });
});

router.post('/', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  const reporter = req.user;
  if (!reporter) return res.status(401).json({ success: false, message: 'Authentication required' });

  const { targetUserId, messageId, reason, details } = (req.body ?? {}) as {
    targetUserId?: unknown; messageId?: unknown; reason?: unknown; details?: unknown;
  };

  if (typeof targetUserId !== 'string' || !targetUserId.trim()) {
    return res.status(400).json({ success: false, message: 'Choose the person you want to report.' });
  }
  if (targetUserId === reporter.id) {
    return res.status(400).json({ success: false, message: 'You cannot report your own account.' });
  }
  if (typeof reason !== 'string' || !REASON_IDS.includes(reason as (typeof REASON_IDS)[number])) {
    return res.status(400).json({ success: false, message: 'Choose a reason for the report.' });
  }
  if (details !== undefined && (typeof details !== 'string' || details.length > 1000)) {
    return res.status(400).json({ success: false, message: 'Keep the details under 1,000 characters.' });
  }
  const target = db.findUserById(targetUserId);
  if (!target) return res.status(404).json({ success: false, message: 'That profile is no longer available.' });

  let matchId: string | null = null;
  if (messageId !== undefined && messageId !== null) {
    if (typeof messageId !== 'string') {
      return res.status(400).json({ success: false, message: 'Invalid message reference.' });
    }
    const message = db.findMessageById(messageId);
    const match = message ? db.findMatchById(message.matchId) : undefined;
    const participant = match && (match.userAId === reporter.id || match.userBId === reporter.id);
    if (!message || !match || !participant) {
      return res.status(404).json({ success: false, message: 'That message is no longer available.' });
    }
    const peerId = match.userAId === reporter.id ? match.userBId : match.userAId;
    if (peerId !== targetUserId) {
      return res.status(400).json({ success: false, message: 'That message is not from this person.' });
    }
    matchId = match.id;
  }

  const reportId = db.createReport({
    reporterId: reporter.id,
    reportedUserId: targetUserId,
    matchId,
    messageId: typeof messageId === 'string' ? messageId : null,
    reason,
    details: typeof details === 'string' ? details : '',
  });

  console.info('[Reports] New report stored', { reportId, reason, hasMessage: Boolean(messageId) });
  return res.json({ success: true, reportId });
});

export default router;
