import { Redirect } from 'expo-router';

// The legacy screen cannot claim verification or collect biometrics.
export default function LegacyVerificationRoute() {
  return <Redirect href="/onboarding/verification-intro" />;
}
