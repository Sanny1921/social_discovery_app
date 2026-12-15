import type { NextFunction, Response } from 'express';
import { db } from '../db/store.js';
import { sqlite } from '../db/sqlite.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { getOnboardingProgress } from './onboarding-progress.js';
export { getOnboardingProgress } from './onboarding-progress.js';

/**
 * Required fields are checked against authoritative SQLite data. Location and
 * face verification are optional; callers can finish after declining location.
 */
export function markOnboardingComplete(userId: string) {
  const user = db.findUserById(userId);
  if (!user) return null;
  const progress = getOnboardingProgress(user);
  if (progress.completed || progress.nextStep !== 'location') return progress;
  const stamp = new Date().toISOString();
  sqlite.prepare('UPDATE users SET onboarding_finished_at = COALESCE(onboarding_finished_at, ?) WHERE id = ?')
    .run(stamp, userId);
  const fresh = db.findUserById(userId);
  return fresh ? getOnboardingProgress(fresh) : null;
}

export function requireCompleteOnboarding(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ success: false, message: 'Authentication required' });
  const onboarding = getOnboardingProgress(req.user);
  if (!onboarding.completed) {
    return res.status(403).json({
      success: false, code: 'ONBOARDING_REQUIRED',
      message: 'Complete onboarding to use this feature.', onboarding,
    });
  }
  next();
}
