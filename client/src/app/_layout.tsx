import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OnboardingProvider } from '../context/OnboardingContext';
import { FONT_FILES } from '../components/ui/AppText';
import OnboardingRouteGuard from '../components/OnboardingRouteGuard';

export default function RootLayout() {
  const [fontsLoaded] = useFonts(FONT_FILES);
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
