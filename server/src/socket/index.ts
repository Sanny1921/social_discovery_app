import { Server as SocketIOServer, Socket } from 'socket.io';
import { Server as HTTPServer } from 'http';
import { verifySocketToken } from '../middleware/auth.js';
import { db } from '../db/store.js';
import { getOnboardingProgress } from '../services/onboarding-progress.js';
import { allowsBrowserOrigin } from '../config/browser-origin.js';
import { notifyPush } from '../services/push.service.js';

let ioInstance: SocketIOServer | null = null;
const userSockets = new Map<string, Set<Socket>>();

type Reply = (value: { success: boolean; code?: number; message?: string; data?: unknown }) => void;

function authenticatedUser(socket: Socket) {
  const token = socket.handshake.auth?.token;
  return typeof token === 'string' ? verifySocketToken(token) : null;
}

function sessionUser(socket: Socket) {
  const user = authenticatedUser(socket);
  return user && getOnboardingProgress(user).completed ? user : null;
}

function reject(ack: unknown, code: number, message: string) {
  if (typeof ack === 'function') (ack as Reply)({ success: false, code, message });
}

export function notifyUser(userId: string, event: string, payload: unknown) {
  for (const socket of userSockets.get(userId) ?? []) {
    if (sessionUser(socket)?.id === userId) socket.emit(event, payload);
  }
}

export function initSocketIO(server: HTTPServer, corsOrigin: string) {
  const permitted = (origin?: string) => allowsBrowserOrigin(origin, corsOrigin);
  ioInstance = new SocketIOServer(server, {
    cors: {
      origin: (origin, callback) => callback(null, permitted(origin)),
      credentials: true,
      methods: ['GET', 'POST'],
    },
    allowRequest: (req, callback) => callback(null, permitted(req.headers.origin)),
    transports: ['polling', 'websocket'],
    maxHttpBufferSize: 16 * 1024,
  });

  ioInstance.use((socket, next) => {
    const user = authenticatedUser(socket);
    if (!user) {
      const error = new Error('Authentication required') as Error & { data?: { code: number } };
      error.data = { code: 401 };
      return next(error);
    }
    if (!getOnboardingProgress(user).completed) {
      const error = new Error('Complete onboarding to use chat') as Error & { data?: { code: number } };
      error.data = { code: 403 };
      return next(error);
    }
    socket.data.userId = user.id;
    next();
  });

  ioInstance.on('connection', (socket) => {
    const userId: string = socket.data.userId;
    const existing = userSockets.get(userId) ?? new Set();
    existing.add(socket);
    userSockets.set(userId, existing);

    socket.on('chat:join', (input: unknown, ack?: Reply) => {
      if (sessionUser(socket)?.id !== userId) return reject(ack, 401, 'Authentication required');
      const matchId = (input as { matchId?: unknown } | null)?.matchId;
      if (typeof matchId !== 'string' || !db.getConversationPeer(matchId, userId)) {
        return reject(ack, 403, 'Conversation unavailable');
      }
      // Delivery is sent to the two currently authenticated users, not to a room
      // whose memberships may still include disconnected/revoked sessions.
      if (typeof ack === 'function') ack({ success: true });
    });

    socket.on('chat:send_message', (input: unknown, ack?: Reply) => {
      if (sessionUser(socket)?.id !== userId) return reject(ack, 401, 'Authentication required');
      const { matchId, receiverId, content, clientMessageId } =
        (input || {}) as { matchId?: unknown; receiverId?: unknown; content?: unknown; clientMessageId?: unknown };
      if (typeof content !== 'string' || !content.trim() || content.length > 2000) {
        return reject(ack, 400, 'Enter a message of up to 2,000 characters.');
      }
      if (clientMessageId !== undefined && (typeof clientMessageId !== 'string' || !/^[a-zA-Z0-9_-]{8,100}$/.test(clientMessageId))) {
        return reject(ack, 400, 'Invalid client message reference.');
      }
      let targetMatchId: string;
      let peerId: string | null;
      if (typeof matchId === 'string' && matchId) {
        targetMatchId = matchId;
        peerId = db.getConversationPeer(matchId, userId);
      } else if (typeof receiverId === 'string' && db.canStartConversation(userId, receiverId)) {
        peerId = receiverId;
        targetMatchId = db.createMatch(userId, receiverId, 'General').id;
      } else {
        return reject(ack, 403, 'Conversation unavailable');
      }
      if (!peerId) return reject(ack, 403, 'Conversation unavailable');

      const messagesBefore = db.countMessages(targetMatchId);
      const message = db.createMessage(targetMatchId, userId, content.trim(), clientMessageId as string | undefined);
      const payload = { ...message, _id: message.id };
      if (typeof ack === 'function') ack({ success: true, data: payload });
      notifyUser(userId, 'chat:receive_message', payload);
      notifyUser(peerId, 'chat:receive_message', payload);

      // Only a message stored by this call notifies: a retried send returns the
      // existing row and must not push twice.
      if (db.countMessages(targetMatchId) > messagesBefore) {
        const isFirstMessage = messagesBefore === 0;
        const senderName = db.findUserById(userId)?.name?.trim() || 'Someone nearby';
        notifyPush(peerId, isFirstMessage ? 'newMatches' : 'newMessages', {
          title: isFirstMessage ? 'New match on VibeMatch' : senderName,
          body: isFirstMessage ? `${senderName} started a chat with you` : content.trim().slice(0, 140),
          data: { type: 'chat', matchId: targetMatchId },
        });
      }
    });

    socket.on('chat:received', (input: unknown, ack?: Reply) => {
      if (sessionUser(socket)?.id !== userId) return reject(ack, 401, 'Authentication required');
      const { matchId, messageId } = (input || {}) as { matchId?: unknown; messageId?: unknown };
      if (typeof matchId !== 'string' || typeof messageId !== 'string') {
        return reject(ack, 400, 'Invalid message reference.');
      }
      const peerId = db.getConversationPeer(matchId, userId);
      if (!peerId) return reject(ack, 403, 'Conversation unavailable.');
      const message = db.markMessageDelivered(matchId, messageId, peerId);
      if (!message) return reject(ack, 403, 'Message unavailable.');
      notifyUser(peerId, 'chat:delivered', message);
      if (typeof ack === 'function') ack({ success: true });
    });

    socket.on('disconnect', () => {
      existing.delete(socket);
      if (!existing.size) userSockets.delete(userId);
    });
  });

  return ioInstance;
}

export function notifyTalkMatch(
  userId: string,
  matchData: { matchId: string; userId: string; topic: string; name?: string; avatar?: string; distance?: string; verified?: boolean }
) {
  if (db.getConversationPeer(matchData.matchId, userId) === matchData.userId) {
    notifyUser(userId, 'talk:matched', matchData);
  }
}
