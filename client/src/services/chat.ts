import { API_BASE_URL } from '../config/api';
import { DEMO_MODE } from '../config/demo';
import { DEMO_CONVERSATIONS, demoApiMessages, DEMO_USERS } from '../data/demoData';
import { getAccessToken } from '../utils/storage';

export interface ChatConversation {
  id: string;
  matchId?: string;
  otherUser?: {
    id: string;
    name: string;
    avatar?: string;
    verified?: boolean;
  };
  lastMessage?: string | { content?: string; createdAt?: string };
  lastMessageTime?: string;
  unreadCount?: number;
  content?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const fetchConversations = async (): Promise<ChatConversation[]> => {
  if (DEMO_MODE) {
    return DEMO_CONVERSATIONS;
  }
  try {
    const token = await getAccessToken();
    if (token) {
      const res = await fetch(`${API_BASE_URL}/matches`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        return data.data;
      }
    }
  } catch (error) {
    console.error('[ChatService] fetchConversations error:', error);
  }
  return [];
};

export interface ChatMessage {
  id: string;
  matchId?: string;
  senderId: string;
  content: string;
  createdAt: string;
  clientMessageId?: string;
  deliveredAt?: string;
}

export interface MeetupInviteDetails {
  place: string;
  date: string;
  time: string;
  note?: string;
}

export interface MeetupInvite extends MeetupInviteDetails {
  id: string;
  matchId: string;
  proposedBy: string;
  recipientId: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED';
  createdAt: string;
}

async function chatRequest(method: string, path: string, body?: unknown) {
  const token = await getAccessToken();
  if (!token) throw new Error('Sign in again to open this conversation.');
  const response = await fetch(`${API_BASE_URL}/matches/${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.message || 'Could not update this conversation.');
  return result;
}

export const fetchConversationMessages = async (matchId: string, page = 1, limit = 50):
  Promise<{ messages: ChatMessage[]; meetups: MeetupInvite[] }> => {
  if (DEMO_MODE) {
    const partnerId = matchId.replace('demo-match-', '');
    const partner = DEMO_USERS[Math.max(0, parseInt(partnerId, 10) - 1) || 0] || DEMO_USERS[0];
    return { messages: demoApiMessages(partner.id), meetups: [] };
  }
  const result = await chatRequest('GET', `${encodeURIComponent(matchId)}/messages?page=${page}&limit=${limit}`);
  return { messages: Array.isArray(result.data) ? result.data : [], meetups: Array.isArray(result.meetups) ? result.meetups : [] };
};

export const endMatchSession = (matchId: string) => chatRequest('PATCH', `${encodeURIComponent(matchId)}/end`);

export const saveMeetupInvite = async (matchId: string, invite: MeetupInviteDetails): Promise<MeetupInvite> =>
  (await chatRequest('POST', `${encodeURIComponent(matchId)}/invite`, invite)).data;
export const updateMeetupInvite = async (matchId: string, proposalId: string, status: Exclude<MeetupInvite['status'], 'PENDING'>):
  Promise<MeetupInvite> =>
  (await chatRequest('PATCH', `${encodeURIComponent(matchId)}/invite/${encodeURIComponent(proposalId)}`, { status })).data;

export interface BlockedUser { id: string; name: string }

async function blockRequest<T>(method: 'GET' | 'PUT' | 'DELETE', userId?: string): Promise<T> {
  const token = await getAccessToken();
  if (!token) throw new Error('Sign in again to manage blocked users.');
  const path = userId ? '/' + encodeURIComponent(userId) : '';
  const response = await fetch(`${API_BASE_URL}/matches/blocked-users${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}` },
  });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.message || 'Could not update blocked users.');
  return result.data as T;
}

export const fetchBlockedUsers = () => blockRequest<BlockedUser[]>('GET');
export const blockUser = (userId: string) => blockRequest<void>('PUT', userId);
export const unblockUser = (userId: string) => blockRequest<void>('DELETE', userId);
