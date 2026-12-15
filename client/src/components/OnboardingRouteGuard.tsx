import { useEffect } from 'react';
import { usePathname, useRouter } from 'expo-router';
import { DEMO_MODE } from '../config/demo';
import { fetchProfileCompletion, ProfileRequestError } from '../services/users';
import { onboardingRoute } from '../utils/onboarding-route';
import { clearAuthStorage } from '../utils/storage';

const APP_ROUTES = /^\/(explore|talk-now|match|chats|profile|settings)(\/|$)/;

export default function OnboardingRouteGuard() {
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (DEMO_MODE || !APP_ROUTES.test(pathname)) return;
    let active = true;
    void (async () => {
      try {
        const progress = await fetchProfileCompletion();
        if (active && !progress.completed) router.replace(onboardingRoute(progress));
      } catch (error) {
        if (active && error instanceof ProfileRequestError && error.status === 401) {
          await clearAuthStorage();
          if (active) router.replace('/onboarding/email');
        }
        // Unavailable service is not proof of sign-out or completion.
        // The protected endpoint itself continues to reject incomplete sessions.
      }
    })();
    return () => { active = false; };
  }, [pathname, router]);
  return null;
}
