import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { OnboardingProvider } from '../context/OnboardingContext';
import { FONT_FILES } from '../components/ui/AppText';

export default function RootLayout() {
  const [fontsLoaded] = useFonts(FONT_FILES);
  if (!fontsLoaded) return null;

  return (
    <OnboardingProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }} />
    </OnboardingProvider>
  );
}
