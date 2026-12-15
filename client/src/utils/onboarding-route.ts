import type { Href } from 'expo-router';

export type OnboardingStep = 'profile' | 'photos' | 'interests' | 'intent' | 'location';
export type OnboardingProgress = {
  completed: boolean;
  nextStep: OnboardingStep | null;
  steps: Record<OnboardingStep, boolean>;
  photoCount: number;
};

const ROUTES: Record<OnboardingStep, Href> = {
  profile: '/onboarding/profile',
  photos: '/onboarding/photos',
  interests: '/onboarding/interests',
  intent: '/onboarding/intent',
  location: '/onboarding/location',
};

export function onboardingRoute(progress?: OnboardingProgress): Href {
  if (progress?.completed === true) return '/talk-now';
  return progress?.nextStep && ROUTES[progress.nextStep] ? ROUTES[progress.nextStep] : '/onboarding/profile';
}
