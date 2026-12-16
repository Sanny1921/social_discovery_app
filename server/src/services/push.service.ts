import { db } from '../db/store.js';

export type PushCategory = 'newMatches' | 'newMessages' | 'talkNow';

export interface PushPayload {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

// Overridable so a test can point at a local catcher.
const EXPO_PUSH_ENDPOINT = process.env.VIBEMATCH_PUSH_ENDPOINT || 'https://exp.host/--/api/v2/push/send';

interface ExpoTicket {
  status?: string;
  message?: string;
  details?: { error?: string };
}

/**
 * Sends one notification to every device the user registered, honouring the
 * per-category switch in Settings. Failures are logged, never thrown: a push
 * problem must not fail the chat or match that triggered it.
 */
export async function sendPushToUser(
  userId: string,
  category: PushCategory,
  payload: PushPayload
): Promise<{ sent: number; reason?: string }> {
  try {
    const prefs = db.getNotificationPrefs(userId);
    if (!prefs[category]) return { sent: 0, reason: 'category_disabled' };
    const tokens = db.getPushTokens(userId);
    if (!tokens.length) return { sent: 0, reason: 'no_tokens' };
    if (process.env.VIBEMATCH_DISABLE_PUSH === '1') return { sent: 0, reason: 'disabled_by_env' };

    const messages = tokens.map((token) => ({
      to: token,
      title: payload.title,
      body: payload.body,
      sound: 'default',
      data: payload.data ?? {},
      channelId: 'default',
    }));

    const response = await fetch(EXPO_PUSH_ENDPOINT, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messages),
    });

    if (!response.ok) {
      console.warn('[Push] Expo push service rejected the request', response.status);
      return { sent: 0, reason: `http_${response.status}` };
    }

    const body = (await response.json()) as { data?: ExpoTicket[] };
    const tickets = Array.isArray(body.data) ? body.data : [];
    let sent = 0;
    tickets.forEach((ticket, index) => {
      if (ticket?.status === 'ok') {
        sent += 1;
        return;
      }
      if (ticket?.details?.error === 'DeviceNotRegistered' && tokens[index]) {
        db.removePushTokenValue(tokens[index]);
      }
    });
    return { sent };
  } catch (error) {
    console.warn('[Push] Send failed', (error as Error)?.message ?? 'unknown');
    return { sent: 0, reason: 'network' };
  }
}

export function notifyPush(userId: string, category: PushCategory, payload: PushPayload): void {
  void sendPushToUser(userId, category, payload);
}
