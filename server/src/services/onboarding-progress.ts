import type { User } from '../db/store.js';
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
