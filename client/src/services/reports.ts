import { API_BASE_URL } from '../config/api';
import { getAccessToken } from '../utils/storage';

/** Must match REPORT_REASONS in server/src/routes/reports.routes.ts. */
export const REPORT_REASONS = [
  { id: 'harassment', label: 'Harassment or threats' },
  { id: 'spam', label: 'Spam or a fake profile' },
  { id: 'nudity', label: 'Nudity or sexual content' },
  { id: 'underage', label: 'Someone under 18' },
  { id: 'scam', label: 'Scam or asking for money' },
  { id: 'other', label: 'Something else' },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]['id'];

export interface ReportInput {
  targetUserId: string;
  reason: ReportReason;
  details?: string;
  messageId?: string;
}

export async function submitReport(input: ReportInput): Promise<{ reportId: string }> {
  const token = await getAccessToken();
  if (!token) throw new Error('Sign in again to report someone.');
  const response = await fetch(`${API_BASE_URL}/reports`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      targetUserId: input.targetUserId,
      reason: input.reason,
      ...(input.messageId ? { messageId: input.messageId } : {}),
      ...(input.details ? { details: input.details } : {}),
    }),
  });
  let body: any = null;
  try { body = await response.json(); } catch { /* non-JSON */ }
  if (!response.ok || !body?.success) {
    throw new Error(body?.message || 'The report could not be sent. Please try again.');
  }
  return { reportId: body.reportId };
}
