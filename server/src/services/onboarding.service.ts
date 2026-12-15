import type { NextFunction, Response } from 'express';
import { db, type User } from '../db/store.js';
import { sqlite } from '../db/sqlite.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { isAdult } from './eligibility.js';

export type OnboardingStep = 'profile' | 'photos' | 'interests' | 'intent' | 'location';

function hasRealName(name: string): boolean {
  return name.trim().length >= 2 && !/^Vibe(?:User)?_/i.test(name.trim());
}

function countDistinct(values: string[]): number {
  return new Set(values.filter(value => typeof value === 'string' && value.trim()).map(value => value.trim().toLowerCase())).size;
}

function isPersistentPhoto(value: string): boolean {
  if (/^\/api\/profile\/photos\/[0-9a-f-]{36}\/content$/i.test(value)) return true;
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function getOnboardingProgress(user: User) {
  const photoCount = new Set(user.photos.filter(isPersistentPhoto)).size;
  const steps: Record<OnboardingStep, boolean> = {
    profile: hasRealName(user.name) && isAdult(user.dateOfBirth) && Boolean(user.gender?.trim()),
    photos: photoCount >= 2,
    interests: countDistinct(user.interests) >= 3,
    intent: countDistinct(user.intents) >= 1,
    location: Boolean(user.onboardingFinishedAt),
  };
  const nextStep = (Object.keys(steps) as OnboardingStep[]).find(step => !steps[step]) ?? null;
  return { completed: nextStep === null, nextStep, photoCount, steps };
}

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
