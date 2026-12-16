import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OnboardingProvider } from '../context/OnboardingContext';
import { FONT_FILES } from '../components/ui/AppText';
import OnboardingRouteGuard from '../components/OnboardingRouteGuard';
import { registerPushToken } from '../services/notifications';

export default function RootLayout() {
  const [fontsLoaded] = useFonts(FONT_FILES);
  // Ask for notification permission once, for a session that already exists.
  useEffect(() => { void registerPushToken(); }, []);
  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <OnboardingProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false }} />
        <OnboardingRouteGuard />
      </OnboardingProvider>
    </SafeAreaProvider>
  );
}
