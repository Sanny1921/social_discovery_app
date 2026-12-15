import { Router, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db/store.js';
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

  const messages = db.getMessagesForMatch(matchId, limit).map((m) => ({
    _id: m.id,
    id: m.id,
    matchId: m.matchId,
    senderId: m.senderId,
    content: m.content,
    createdAt: m.createdAt,
  }));

  return res.json({
    success: true,
    data: messages,
  });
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
  if ([place, date, time].some((value) => typeof value !== 'string' || !value.trim() || value.length > 160) ||
      (note !== undefined && (typeof note !== 'string' || note.length > 500))) {
    return res.status(400).json({ success: false, message: 'Provide a valid meetup place, date and time.' });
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

  const inviteText = `📍 Meetup Invite: ${proposal.place} on ${proposal.date} at ${proposal.time}`;
  db.createMessage(matchId, req.user.id, inviteText);

  return res.json({
    success: true,
    data: proposal,
  });
});

export default router;

