import { Router, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db/store.js';
import { notifyUser } from '../socket/index.js';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();
router.use(authMiddleware);

function requirePeer(req: AuthenticatedRequest, res: Response): string | null {
  const peer = db.getConversationPeer(String(req.params.id), req.user!.id);
  if (!peer) res.status(403).json({ success: false, message: 'Conversation unavailable' });
  return peer;
}

router.get('/', (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false });
  const userId = req.user.id;

  const matches = db.getMatchesForUser(userId);
  const conversations = matches.filter((m) => db.getConversationPeer(m.id, userId)).map((m) => {
    const otherId = m.userAId === userId ? m.userBId : m.userAId;
    const otherUser = db.findUserById(otherId);
    const lastMsg = db.getLastMessageForMatch(m.id);

    return {
      id: m.id,
      matchId: m.id,
      otherUser: {
        id: otherId,
        name: otherUser?.name || 'VibeMatch User',
        verified: otherUser?.isVerified === true,
        avatar: otherUser?.photos[0] || otherUser?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&h=400&q=80',
      },
      lastMessage: lastMsg ? lastMsg.content : `Connected via Talk Now (${m.topic})`,
      lastMessageTime: lastMsg
        ? new Date(lastMsg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : 'Just now',
      updatedAt: lastMsg ? lastMsg.createdAt : m.createdAt,
    };
  });

  return res.json({
    success: true,
    data: conversations,
  });
});

router.get('/blocked-users', (req: AuthenticatedRequest, res: Response) => {
  return res.json({ success: true, data: db.getBlockedUsers(req.user!.id) });
});

router.put('/blocked-users/:userId', (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const peerId = String(req.params.userId);
  if (userId === peerId || !db.findUserById(peerId)) {
    return res.status(404).json({ success: false, message: 'Profile unavailable' });
  }
  db.blockUser(userId, peerId);
  return res.json({ success: true });
});

router.delete('/blocked-users/:userId', (req: AuthenticatedRequest, res: Response) => {
  db.unblockUser(req.user!.id, String(req.params.userId));
  return res.json({ success: true });
});

router.get('/:id/messages', (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false });
  const matchId = req.params.id as string;
  if (!requirePeer(req, res)) return;
  const limit = Math.max(1, Math.min(100, Number.parseInt(String(req.query.limit), 10) || 50));

  const messages = db.getMessagesForMatch(matchId, limit);
  return res.json({ success: true, data: messages, meetups: db.getMeetProposalsForMatch(matchId) });
});

router.patch('/:id/end', (req: AuthenticatedRequest, res: Response) => {
  const matchId = req.params.id as string;
  if (!requirePeer(req, res)) return;
  const ended = db.endMatch(matchId);
  return res.json({ success: ended });
});

router.post('/:id/block', (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false });
  const matchId = req.params.id as string;
  const otherId = requirePeer(req, res);
  if (!otherId) return;
  db.blockUser(req.user.id, otherId);

  return res.json({ success: true, message: 'User blocked' });
});

router.post('/:id/invite', (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false });
  const matchId = req.params.id as string;
  const recipientId = requirePeer(req, res);
  if (!recipientId) return;
  const { place, date, time, note } = req.body || {};
  const dateValid = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
  if (typeof place !== 'string' || !place.trim() || place.length > 160 || !dateValid ||
      typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
      (note !== undefined && (typeof note !== 'string' || note.length > 500))) {
    return res.status(400).json({ success: false, message: 'Provide a place, date (YYYY-MM-DD) and time (HH:MM).' });
  }
  if (db.getMeetProposalsForMatch(matchId).some((item) => item.status === 'PENDING' && item.proposedBy === req.user!.id)) {
    return res.status(409).json({ success: false, message: 'You already have a pending meetup invitation.' });
  }

  const proposal = db.createMeetProposal({
    id: uuidv4(),
    matchId,
    proposedBy: req.user.id,
    recipientId,
    place: place.trim(),
    date: date.trim(),
    time: time.trim(),
    note: note || '',
    status: 'PENDING',
    createdAt: new Date().toISOString(),
  });

  notifyUser(recipientId, 'chat:meetup', proposal);
  notifyUser(req.user!.id, 'chat:meetup', proposal);
  return res.json({ success: true, data: proposal });
});

router.patch('/:id/invite/:proposalId', (req: AuthenticatedRequest, res: Response) => {
  const peerId = requirePeer(req, res);
  if (!peerId) return;
  const { status } = req.body || {};
  if (status !== 'ACCEPTED' && status !== 'DECLINED' && status !== 'CANCELLED') {
    return res.status(400).json({ success: false, message: 'Invalid meetup status.' });
  }
  const matchId = String(req.params.id);
  const proposalId = String(req.params.proposalId);
  const existing = db.getMeetProposalsForMatch(matchId).find(item => item.id === proposalId);
  if (!existing || (status === 'CANCELLED' ? existing.proposedBy : existing.recipientId) !== req.user!.id) {
    return res.status(403).json({ success: false, message: 'You cannot change this invitation.' });
  }
  const proposal = db.updateMeetProposal(matchId, proposalId, req.user!.id, status);
  if (!proposal) return res.status(409).json({ success: false, message: 'This invitation has already been resolved.' });
  notifyUser(req.user!.id, 'chat:meetup', proposal);
  notifyUser(peerId, 'chat:meetup', proposal);
  return res.json({ success: true, data: proposal });
});

export default router;
